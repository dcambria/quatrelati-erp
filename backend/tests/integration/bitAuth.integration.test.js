// =====================================================
// Testes de Integração - Login pelo bit-auth (IdP falso)
// O pool é uma memória mínima com as tabelas usuarios e sessoes_bitauth;
// o cliente do SDK é um dublê. As classes de erro são as reais do pacote.
// =====================================================

const request = require('supertest');
const express = require('express');

jest.mock('../../src/services/bitAuth', () => ({
    ...jest.requireActual('../../src/services/bitAuth'),
    obterBitAuth: jest.fn(),
}));

const { obterBitAuth } = require('../../src/services/bitAuth');
const criarRotasBitAuth = require('../../src/routes/bitAuth');
const { authMiddleware } = require('../../src/middleware/auth');

// ---------- pool em memória ----------
const criarPool = (usuarios) => {
    const sessoes = new Map();
    const query = jest.fn(async (sql, p = []) => {
        const s = sql.replace(/\s+/g, ' ').trim();
        if (s.includes('FROM usuarios WHERE bit_auth_sub')) {
            return { rows: usuarios.filter((u) => u.bit_auth_sub === p[0]) };
        }
        if (s.startsWith('UPDATE usuarios SET bit_auth_sub')) {
            const u = usuarios.find(
                (x) => x.email.toLowerCase() === p[1].toLowerCase() && !x.bit_auth_sub && x.ativo
            );
            if (!u) return { rows: [] };
            u.bit_auth_sub = p[0];
            return { rows: [u] };
        }
        if (s.includes('FROM usuarios WHERE id')) {
            return { rows: usuarios.filter((u) => u.id === p[0]) };
        }
        if (s.startsWith('INSERT INTO sessoes_bitauth')) {
            sessoes.set(p[0], {
                id: p[0], usuario_id: p[1], sub: p[2], sid: p[3], dados: p[4],
                iniciada_em: p[5], ultima_atividade_em: p[5], ultima_revalidacao: p[5],
            });
            return { rows: [] };
        }
        if (s.startsWith('SELECT * FROM sessoes_bitauth')) {
            return { rows: sessoes.has(p[0]) ? [sessoes.get(p[0])] : [] };
        }
        if (s.startsWith('UPDATE sessoes_bitauth SET dados')) {
            Object.assign(sessoes.get(p[0]), {
                dados: p[1], ultima_atividade_em: p[2], ultima_revalidacao: p[3],
            });
            return { rows: [] };
        }
        if (s.startsWith('UPDATE sessoes_bitauth SET ultima_atividade_em')) {
            sessoes.get(p[0]).ultima_atividade_em = p[1];
            return { rows: [] };
        }
        if (s.startsWith('DELETE FROM sessoes_bitauth')) {
            const campo = s.includes('WHERE id') ? 'id' : s.includes('WHERE sid') ? 'sid' : 'sub';
            const apagadas = [...sessoes.values()].filter((x) => x[campo] === p[0]);
            apagadas.forEach((x) => sessoes.delete(x.id));
            return { rows: apagadas.map((x) => ({ dados: x.dados })) };
        }
        throw new Error(`SQL não previsto no teste: ${s}`);
    });
    return { query, sessoes };
};

// ---------- IdP falso ----------
const sessaoDoIdp = (extra = {}) => ({
    accessToken: 'at', expiraEm: 9999999999, refreshToken: 'rt', idToken: 'it', escopo: 'openid',
    claims: { sub: 'sub-1', email: 'wilson@laticinioquatrelati.com.br', email_verified: true },
    sub: 'sub-1', sid: 'sid-1', tenantId: 'quatrelati', versaoIdp: null,
    tenantsDisponiveis: [], fotoVersao: null, destinoPosLogin: '/',
    ...extra,
});

const criarCliente = (sessao = sessaoDoIdp()) => ({
    iniciarLogin: jest.fn().mockResolvedValue({ url: 'https://auth.test/authorize?x=1', pendente: 'pend-1' }),
    concluirLogin: jest.fn().mockResolvedValue(sessao),
    encerrar: jest.fn().mockResolvedValue(true),
    montarLogout: jest.fn().mockResolvedValue('https://auth.test/end-session?y=2'),
    validarAvisoDeLogout: jest.fn(),
    politica: jest.fn().mockResolvedValue({ sessaoAbsolutaSegundos: 0, inatividadeSegundos: 0, revalidacaoMaximaSegundos: 300 }),
    precisaRevalidar: jest.fn().mockResolvedValue(false),
    revalidar: jest.fn().mockResolvedValue('ativa'),
});

const montarApp = (pool, cliente) => {
    obterBitAuth.mockResolvedValue(cliente);
    const app = express();
    app.use((req, res, next) => { req.db = pool; next(); });
    app.use('/api/auth', criarRotasBitAuth({ obterCliente: async () => cliente }));
    app.get('/api/protegida', authMiddleware, (req, res) =>
        res.json({ id: req.userId, email: req.userEmail, nivel: req.userNivel })
    );
    return app;
};

const wilson = () => ({
    id: 7, nome: 'Wilson', email: 'wilson@laticinioquatrelati.com.br',
    nivel: 'admin', ativo: true, bit_auth_sub: null,
});

const cookieDe = (res, nome) => {
    const linha = (res.headers['set-cookie'] || []).find((c) => c.startsWith(`${nome}=`));
    return linha ? linha.split(';')[0] : null;
};

describe('Login pelo bit-auth', () => {
    let usuarios, pool, cliente, app;

    beforeEach(() => {
        usuarios = [wilson()];
        pool = criarPool(usuarios);
        cliente = criarCliente();
        app = montarApp(pool, cliente);
    });

    describe('GET /entrar', () => {
        it('guarda o fluxo em cookie HttpOnly e redireciona ao bit-auth', async () => {
            const res = await request(app).get('/api/auth/entrar');
            expect(res.status).toBe(302);
            expect(res.headers.location).toBe('https://auth.test/authorize?x=1');
            const linha = res.headers['set-cookie'].find((c) => c.startsWith('bitauth_fluxo=pend-1'));
            expect(linha).toMatch(/HttpOnly/i);
            expect(linha).toMatch(/SameSite=Lax/i);
        });
    });

    describe('GET /callback', () => {
        it('sem o cookie do fluxo responde 400 e não cria sessão', async () => {
            const res = await request(app).get('/api/auth/callback?code=a&state=b');
            expect(res.status).toBe(400);
            expect(cliente.concluirLogin).not.toHaveBeenCalled();
            expect(pool.sessoes.size).toBe(0);
        });

        it('com state errado (SDK recusa) responde 400, sem sessão e sem vínculo', async () => {
            cliente.concluirLogin.mockRejectedValue(new Error('state não confere'));
            const res = await request(app)
                .get('/api/auth/callback?code=a&state=errado')
                .set('Cookie', 'bitauth_fluxo=pend-1');
            expect(res.status).toBe(400);
            expect(pool.sessoes.size).toBe(0);
            expect(usuarios[0].bit_auth_sub).toBeNull();
        });

        it('entrega a query crua e o pendente ao SDK', async () => {
            await request(app)
                .get('/api/auth/callback?code=a&state=b&iss=https%3A%2F%2Fauth.test')
                .set('Cookie', 'bitauth_fluxo=pend-1');
            expect(cliente.concluirLogin).toHaveBeenCalledWith(
                'code=a&state=b&iss=https%3A%2F%2Fauth.test',
                'pend-1'
            );
        });

        it('email_verified verdadeiro: vincula pelo e-mail, grava o sub e abre a sessão', async () => {
            const res = await request(app)
                .get('/api/auth/callback?code=a&state=b')
                .set('Cookie', 'bitauth_fluxo=pend-1');
            expect(res.status).toBe(302);
            expect(res.headers.location).toBe('/');
            expect(usuarios[0].bit_auth_sub).toBe('sub-1');
            const cookie = cookieDe(res, 'bitauth_sessao');
            expect(cookie).toBeTruthy();
            expect(pool.sessoes.size).toBe(1);
            // o fluxo é descartado
            expect(res.headers['set-cookie'].some((c) => c.startsWith('bitauth_fluxo=;'))).toBe(true);
        });

        it('email_verified falso e sem vínculo: 403, nada gravado, refresh revogado', async () => {
            cliente.concluirLogin.mockResolvedValue(
                sessaoDoIdp({ claims: { sub: 'sub-1', email: 'wilson@laticinioquatrelati.com.br', email_verified: false } })
            );
            const res = await request(app)
                .get('/api/auth/callback?code=a&state=b')
                .set('Cookie', 'bitauth_fluxo=pend-1')
                .set('Accept', 'application/json');
            expect(res.status).toBe(403);
            expect(res.body.codigo).toBe('email_nao_verificado');
            expect(usuarios[0].bit_auth_sub).toBeNull();
            expect(pool.sessoes.size).toBe(0);
            expect(cliente.encerrar).toHaveBeenCalled();
        });

        it("email_verified como string 'true' não conta (G4: booleano estrito)", async () => {
            cliente.concluirLogin.mockResolvedValue(
                sessaoDoIdp({ claims: { sub: 'sub-1', email: 'wilson@laticinioquatrelati.com.br', email_verified: 'true' } })
            );
            const res = await request(app)
                .get('/api/auth/callback?code=a&state=b')
                .set('Cookie', 'bitauth_fluxo=pend-1')
                .set('Accept', 'application/json');
            expect(res.status).toBe(403);
            expect(usuarios[0].bit_auth_sub).toBeNull();
        });

        it('sem usuário local: 403', async () => {
            usuarios.length = 0;
            const res = await request(app)
                .get('/api/auth/callback?code=a&state=b')
                .set('Cookie', 'bitauth_fluxo=pend-1')
                .set('Accept', 'application/json');
            expect(res.status).toBe(403);
            expect(res.body.codigo).toBe('sem_usuario');
            expect(pool.sessoes.size).toBe(0);
        });

        it('depois do vínculo, a chave é o sub: e-mail não verificado ainda entra', async () => {
            usuarios[0].bit_auth_sub = 'sub-1';
            cliente.concluirLogin.mockResolvedValue(
                sessaoDoIdp({ claims: { sub: 'sub-1', email: 'outro@x.com', email_verified: false } })
            );
            const res = await request(app)
                .get('/api/auth/callback?code=a&state=b')
                .set('Cookie', 'bitauth_fluxo=pend-1');
            expect(res.status).toBe(302);
            expect(pool.sessoes.size).toBe(1);
        });

        it('conta local já vinculada a outro sub não é tomada pelo e-mail', async () => {
            usuarios[0].bit_auth_sub = 'sub-de-outra-pessoa';
            const res = await request(app)
                .get('/api/auth/callback?code=a&state=b')
                .set('Cookie', 'bitauth_fluxo=pend-1')
                .set('Accept', 'application/json');
            expect(res.status).toBe(403);
            expect(usuarios[0].bit_auth_sub).toBe('sub-de-outra-pessoa');
        });

        it('usuário inativo: 403', async () => {
            usuarios[0].bit_auth_sub = 'sub-1';
            usuarios[0].ativo = false;
            const res = await request(app)
                .get('/api/auth/callback?code=a&state=b')
                .set('Cookie', 'bitauth_fluxo=pend-1')
                .set('Accept', 'application/json');
            expect(res.status).toBe(403);
            expect(res.body.codigo).toBe('inativo');
        });
    });

    describe('authMiddleware com a sessão do bit-auth', () => {
        const entrar = async () => {
            const res = await request(app)
                .get('/api/auth/callback?code=a&state=b')
                .set('Cookie', 'bitauth_fluxo=pend-1');
            return cookieDe(res, 'bitauth_sessao');
        };

        it('popula userId, userEmail e userNivel a partir de usuarios (autorização local)', async () => {
            const cookie = await entrar();
            const res = await request(app).get('/api/protegida').set('Cookie', cookie);
            expect(res.status).toBe(200);
            expect(res.body).toEqual({ id: 7, email: 'wilson@laticinioquatrelati.com.br', nivel: 'admin' });
        });

        it('cookie desconhecido: 401', async () => {
            const res = await request(app).get('/api/protegida').set('Cookie', 'bitauth_sessao=nao-existe');
            expect(res.status).toBe(401);
        });

        it("revalidar 'indeterminada' mantém a sessão", async () => {
            const cookie = await entrar();
            cliente.precisaRevalidar.mockResolvedValue(true);
            cliente.revalidar.mockResolvedValue('indeterminada');
            const res = await request(app).get('/api/protegida').set('Cookie', cookie);
            expect(res.status).toBe(200);
            expect(pool.sessoes.size).toBe(1);
            expect(cliente.encerrar).not.toHaveBeenCalled();
        });

        it("revalidar 'revogada' derruba a sessão e revoga o refresh", async () => {
            const cookie = await entrar();
            cliente.precisaRevalidar.mockResolvedValue(true);
            cliente.revalidar.mockResolvedValue('revogada');
            const res = await request(app).get('/api/protegida').set('Cookie', cookie);
            expect(res.status).toBe(401);
            expect(pool.sessoes.size).toBe(0);
            expect(cliente.encerrar).toHaveBeenCalled();
        });

        it("revalidar 'ativa' grava o novo instante de revalidação", async () => {
            const cookie = await entrar();
            cliente.precisaRevalidar.mockResolvedValue(true);
            const antes = [...pool.sessoes.values()][0].ultima_revalidacao;
            await new Promise((r) => setTimeout(r, 1100));
            const res = await request(app).get('/api/protegida').set('Cookie', cookie);
            expect(res.status).toBe(200);
            expect([...pool.sessoes.values()][0].ultima_revalidacao).toBeGreaterThan(antes);
        });

        it('política indisponível não derruba a sessão', async () => {
            const cookie = await entrar();
            cliente.politica.mockRejectedValue(new Error('idp fora'));
            const res = await request(app).get('/api/protegida').set('Cookie', cookie);
            expect(res.status).toBe(200);
        });

        it('sessão local vencida pela política cai com 401', async () => {
            const cookie = await entrar();
            cliente.politica.mockResolvedValue({ sessaoAbsolutaSegundos: 1, inatividadeSegundos: 0, revalidacaoMaximaSegundos: 300 });
            [...pool.sessoes.values()][0].iniciada_em = 1; // 1970
            const res = await request(app).get('/api/protegida').set('Cookie', cookie);
            expect(res.status).toBe(401);
            expect(pool.sessoes.size).toBe(0);
        });

        it('usuário desativado depois do login perde a sessão', async () => {
            const cookie = await entrar();
            usuarios[0].ativo = false;
            const res = await request(app).get('/api/protegida').set('Cookie', cookie);
            expect(res.status).toBe(401);
            expect(pool.sessoes.size).toBe(0);
        });
    });

    describe('POST /sair', () => {
        it('encerra a sessão, revoga o refresh e devolve a URL do end-session', async () => {
            const res0 = await request(app)
                .get('/api/auth/callback?code=a&state=b')
                .set('Cookie', 'bitauth_fluxo=pend-1');
            const cookie = cookieDe(res0, 'bitauth_sessao');
            const res = await request(app).post('/api/auth/sair').set('Cookie', cookie);
            expect(res.status).toBe(200);
            expect(res.body.redirect).toBe('https://auth.test/end-session?y=2');
            expect(cliente.encerrar).toHaveBeenCalled();
            expect(pool.sessoes.size).toBe(0);
        });

        it('sem sessão devolve a raiz', async () => {
            const res = await request(app).post('/api/auth/sair');
            expect(res.body.redirect).toBe('/');
        });
    });

    describe('POST /backchannel-logout', () => {
        const abrirSessao = async () => {
            await request(app)
                .get('/api/auth/callback?code=a&state=b')
                .set('Cookie', 'bitauth_fluxo=pend-1');
        };

        it('aviso válido com sid derruba só aquela sessão e revoga o refresh', async () => {
            await abrirSessao();
            cliente.validarAvisoDeLogout.mockResolvedValue({ sub: 'sub-1', sid: 'sid-1' });
            const res = await request(app).post('/api/auth/backchannel-logout').type('form').send({ logout_token: 'jwt' });
            expect(res.status).toBe(200);
            expect(res.headers['cache-control']).toBe('no-store');
            expect(pool.sessoes.size).toBe(0);
            expect(cliente.encerrar).toHaveBeenCalled();
        });

        it('aviso sem sid derruba todas as sessões do sub', async () => {
            await abrirSessao();
            await abrirSessao();
            expect(pool.sessoes.size).toBe(2);
            cliente.validarAvisoDeLogout.mockResolvedValue({ sub: 'sub-1', sid: null });
            await request(app).post('/api/auth/backchannel-logout').type('form').send({ logout_token: 'jwt' });
            expect(pool.sessoes.size).toBe(0);
        });

        it('token inválido responde 400 e mantém as sessões', async () => {
            await abrirSessao();
            const { ErroDeValidacao } = await import('@bureau/auth-rp');
            cliente.validarAvisoDeLogout.mockRejectedValue(new ErroDeValidacao('assinatura inválida'));
            const res = await request(app).post('/api/auth/backchannel-logout').type('form').send({ logout_token: 'x' });
            expect(res.status).toBe(400);
            expect(pool.sessoes.size).toBe(1);
        });
    });
});

describe('Flag do login antigo', () => {
    const { legacyAtivo } = jest.requireActual('../../src/services/bitAuth');
    const cinco = {
        BIT_AUTH_ISSUER: 'https://auth.test', BIT_AUTH_CLIENT_ID: 'c', BIT_AUTH_CLIENT_SECRET: 's',
        BIT_AUTH_REDIRECT_URI: 'https://e/cb', BIT_AUTH_POST_LOGOUT_URI: 'https://e/',
    };

    it('fica ativo enquanto o bit-auth não está configurado (deploy antes do corte não tranca ninguém)', () => {
        expect(legacyAtivo({})).toBe(true);
    });
    it('com o bit-auth configurado, só AUTH_LEGACY=1 mantém o login antigo', () => {
        expect(legacyAtivo({ ...cinco })).toBe(false);
        expect(legacyAtivo({ ...cinco, AUTH_LEGACY: '0' })).toBe(false);
        expect(legacyAtivo({ ...cinco, AUTH_LEGACY: '1' })).toBe(true);
    });
});
