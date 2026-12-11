// =====================================================
// Login pelo bit-auth (@bureau/auth-rp)
// v1.0.0 - Cliente do SDK, armazenamento do fluxo e anti-replay em Postgres
// O protocolo OIDC inteiro mora no pacote; aqui só ficam a configuração e a
// persistência que o pacote deixa para a aplicação.
// =====================================================

// O SDK é ESM e o backend é CommonJS: o import dinâmico vale em qualquer Node >= 20
let sdkPromise = null;
const carregarSdk = () => {
    if (!sdkPromise) sdkPromise = import('@bureau/auth-rp');
    return sdkPromise;
};

const VARIAVEIS = [
    'BIT_AUTH_ISSUER',
    'BIT_AUTH_CLIENT_ID',
    'BIT_AUTH_CLIENT_SECRET',
    'BIT_AUTH_REDIRECT_URI',
    'BIT_AUTH_POST_LOGOUT_URI',
];

/**
 * Lê a configuração do ambiente. Sem padrão para issuer nem segredo (C0).
 * @param {Object} env - process.env
 * @returns {Object} valores das cinco variáveis
 * @throws {Error} quando alguma faltar
 */
const lerConfiguracao = (env = process.env) => {
    const faltando = VARIAVEIS.filter((nome) => !env[nome]);
    if (faltando.length > 0) {
        throw new Error(`bit-auth: variáveis não definidas: ${faltando.join(', ')}`);
    }
    return {
        issuer: env.BIT_AUTH_ISSUER,
        clientId: env.BIT_AUTH_CLIENT_ID,
        clientSecret: env.BIT_AUTH_CLIENT_SECRET,
        redirectUri: env.BIT_AUTH_REDIRECT_URI,
        postLogoutRedirectUri: env.BIT_AUTH_POST_LOGOUT_URI,
    };
};

/**
 * Armazenamento do fluxo de login em Postgres.
 * consumir é atômico: DELETE ... RETURNING, então um state só vale uma vez
 * mesmo com mais de um processo (C6).
 */
const criarArmazenamento = (pool) => ({
    async guardar(chave, valor, ttlSegundos) {
        await pool.query(
            `INSERT INTO bit_auth_fluxo (chave, valor, expira_em)
             VALUES ($1, $2, NOW() + ($3 || ' seconds')::interval)
             ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, expira_em = EXCLUDED.expira_em`,
            [chave, valor, String(ttlSegundos)]
        );
        // Limpeza oportunista de expirados
        await pool.query('DELETE FROM bit_auth_fluxo WHERE expira_em < NOW()');
    },
    async consumir(chave) {
        const result = await pool.query(
            'DELETE FROM bit_auth_fluxo WHERE chave = $1 AND expira_em >= NOW() RETURNING valor',
            [chave]
        );
        return result.rows.length > 0 ? result.rows[0].valor : null;
    },
});

/**
 * Anti-replay do logout_token (C4): true se o jti já foi visto.
 * O INSERT ... ON CONFLICT é atômico entre processos.
 * @param {number} expiraEm - epoch em segundos
 */
const criarRegistroDeJti = (pool) => async (jti, expiraEm) => {
    await pool.query('DELETE FROM bit_auth_jti WHERE expira_em < NOW()');
    const result = await pool.query(
        `INSERT INTO bit_auth_jti (jti, expira_em) VALUES ($1, to_timestamp($2))
         ON CONFLICT (jti) DO NOTHING RETURNING jti`,
        [jti, expiraEm]
    );
    return result.rows.length === 0;
};

/**
 * Monta o ClienteBitAuth: um por processo, compartilhado entre as requisições.
 * @param {Object} pool - pool do pg
 * @param {Object} env - process.env
 */
const criarBitAuth = async (pool, env = process.env) => {
    const { ClienteBitAuth, criarConfig } = await carregarSdk();
    return new ClienteBitAuth(
        criarConfig({
            ...lerConfiguracao(env),
            armazenamento: criarArmazenamento(pool),
            registroDeJti: criarRegistroDeJti(pool),
        })
    );
};

/**
 * O bit-auth está configurado neste ambiente? (as cinco variáveis presentes)
 */
const bitAuthConfigurado = (env = process.env) => VARIAVEIS.every((nome) => Boolean(env[nome]));

/**
 * O login antigo (senha, link mágico, WhatsApp, JWT Bearer) segue valendo?
 * Só com AUTH_LEGACY=1 — ou enquanto o bit-auth não está configurado, porque aí não
 * há outro jeito de entrar e um deploy antes do corte não pode trancar ninguém.
 */
const legacyAtivo = (env = process.env) => env.AUTH_LEGACY === '1' || !bitAuthConfigurado(env);

// Um cliente por processo. A promessa é guardada para duas requisições simultâneas
// não montarem dois clientes.
let clientePromise = null;
const obterBitAuth = (pool, env = process.env) => {
    if (!clientePromise) {
        clientePromise = criarBitAuth(pool, env).catch((erro) => {
            clientePromise = null; // tenta de novo na próxima requisição
            throw erro;
        });
    }
    return clientePromise;
};
const reiniciarBitAuth = () => {
    clientePromise = null;
};

/**
 * Acha o usuário local de quem acabou de entrar no bit-auth.
 * A chave é o sub. No primeiro login, casa pelo e-mail só com email_verified === true
 * (booleano estrito, G4) e grava o sub; dali em diante só o sub vale.
 * @returns {Promise<{usuario?: Object, motivo?: string}>}
 */
const vincularUsuario = async (pool, claims) => {
    const sub = typeof claims.sub === 'string' ? claims.sub : null;
    if (!sub) return { motivo: 'sem_sub' };

    const campos = 'id, nome, email, nivel, ativo';

    const porSub = await pool.query(
        `SELECT ${campos} FROM usuarios WHERE bit_auth_sub = $1`,
        [sub]
    );
    if (porSub.rows.length > 0) {
        const usuario = porSub.rows[0];
        return usuario.ativo ? { usuario } : { motivo: 'inativo' };
    }

    if (claims.email_verified !== true || typeof claims.email !== 'string') {
        return { motivo: 'email_nao_verificado' };
    }

    // O UPDATE condicional (bit_auth_sub IS NULL) impede trocar o vínculo de quem já tem outro sub
    const vinculo = await pool.query(
        `UPDATE usuarios SET bit_auth_sub = $1, updated_at = CURRENT_TIMESTAMP
          WHERE LOWER(email) = LOWER($2) AND bit_auth_sub IS NULL AND ativo = true
          RETURNING ${campos}`,
        [sub, claims.email]
    );
    if (vinculo.rows.length > 0) return { usuario: vinculo.rows[0] };

    return { motivo: 'sem_usuario' };
};

module.exports = {
    carregarSdk,
    bitAuthConfigurado,
    legacyAtivo,
    obterBitAuth,
    reiniciarBitAuth,
    vincularUsuario,
    VARIAVEIS,
    lerConfiguracao,
    criarArmazenamento,
    criarRegistroDeJti,
    criarBitAuth,
};
