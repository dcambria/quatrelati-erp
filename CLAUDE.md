# Sistema de Pedidos - Laticínio Quatrelati

## Ambiente de Produção

**URL:** https://erp.laticinioquatrelati.com.br
**Servidor:** notebook `cambrasair` (Ubuntu), atrás do tunnel Cloudflare `649f04c9` — desde 09/12/2026; o EC2/Plesk não tem mais o ERP.
**SSH:** `ssh cambrasair.bureau-it.com`
**Código:** `~/apps/quatrelati-erp/` · **Compose e `.env`:** `~/apps/quatrelati-erp-deploy/`

O compose e o backup moram no repositório bit-infra (`deploy/quatrelati-erp/`). **Deploy é trabalho da sessão do bit-infra**: ela dá `git pull` no código e `docker compose up -d --build` (imagens construídas no próprio notebook, que passam o segredo `npm_token_bureau` ao build do backend). Não há deploy por GitHub Actions: o `deploy.yml` e o `deploy-quatrelati.sh` (Plesk) foram removidos. Antes de pedir deploy, rode `./preflight.sh`.

---

## Stack de Produção

| Componente | Tecnologia |
|------------|------------|
| Containers | Docker Compose |
| Banco | PostgreSQL 15 Alpine |
| Backend | Node.js 22 + Express.js 5 |
| Frontend | Next.js 15 (standalone) |
| Túnel | Cloudflare Tunnel |
| CDN/WAF | Cloudflare |
| Email | AWS SES |

---

## Comandos de Deploy (executados pelo bit-infra, no cambrasair)

```bash
cd ~/apps/quatrelati-erp && git pull
cd ~/apps/quatrelati-erp-deploy
docker compose logs -f
docker compose up -d --build
```

Backup do banco: `deploy/quatrelati-erp/backup.sh` do bit-infra.

---

## AWS

- **IAM Role:** IAM_Plesk
- **SES Region:** us-east-1
- **Domínios verificados SES:** bit-bpo.com
- **Emails verificados:** daniel.cambria@bureau-it.com, noreply@bit-bpo.com

---

## Cloudflare

- **Zone ID:** `be3ec7c3ee6f7307d252a6915955609c`
- **Domínio:** laticinioquatrelati.com.br
- **Token:** Armazenado em `.env` (CLOUDFLARE_TOKEN)

### Comandos de Cache

```bash
# Purge total do cache
curl -X POST "https://api.cloudflare.com/client/v4/zones/${CLOUDFLARE_ZONE_ID}/purge_cache" \
  -H "Authorization: Bearer ${CLOUDFLARE_TOKEN}" \
  -H "Content-Type: application/json" \
  --data '{"purge_everything":true}'

# Purge de URLs específicas
curl -X POST "https://api.cloudflare.com/client/v4/zones/${CLOUDFLARE_ZONE_ID}/purge_cache" \
  -H "Authorization: Bearer ${CLOUDFLARE_TOKEN}" \
  -H "Content-Type: application/json" \
  --data '{"files":["https://erp.laticinioquatrelati.com.br/path/to/file"]}'
```

---

## Arquivos de Produção

- `docker-compose.plesk.yml` - Legado do Plesk (referência; o compose real está no bit-infra)

---

## Agente de Desenvolvimento Contínuo

### Regras do Agente

#### O que FAZER
- Melhorar componentes existentes
- Corrigir bugs encontrados
- Otimizar performance
- Aplicar design system Liquid Glass consistentemente
- Adicionar testes
- Usar cores Quatrelati (gold, blue, green)
- Manter compatibilidade com dark mode

#### O que NÃO FAZER
- Criar novas páginas além das especificadas
- Mudar a stack tecnológica
- Remover funcionalidades existentes
- Ignorar dark mode
- Usar cores fora da paleta Quatrelati
- Criar fallbacks para scripts inexistentes

### Comandos Úteis

```bash
# Subir ambiente completo
docker-compose up -d

# Desenvolvimento frontend
cd frontend && npm run dev

# Desenvolvimento backend
cd backend && npm run dev

# Rodar testes
npm test

# Verificar código
npm run lint
```

### Padrões de Código

- Componentes funcionais com hooks
- Async/await para operações assíncronas
- Tratamento de erros com try/catch
- Comentários em português
- Variáveis e funções em inglês
- Estilo Liquid Glass em todos componentes
- Variáveis sempre entre aspas

### Paleta de Cores

```css
/* Quatrelati Gold - Primária */
--quatrelati-gold-500: #D4A017;

/* Quatrelati Blue - Secundária */
--quatrelati-blue-500: #3B82F6;

/* Quatrelati Green - Sucesso */
--quatrelati-green-500: #22C55E;

/* Cream - Background Light */
--cream-50: #FFFEF7;
```

### Estrutura de Arquivos

```
frontend/app/
├── (auth)/login/page.js       # Página de login
├── (dashboard)/
│   ├── layout.js              # Layout com sidebar
│   ├── page.js                # Dashboard principal
│   ├── pedidos/page.js        # CRUD de pedidos
│   ├── clientes/page.js       # CRUD de clientes
│   ├── produtos/page.js       # CRUD de produtos
│   └── usuarios/page.js       # CRUD de usuários (admin)
├── components/
│   ├── ui/                    # Componentes base
│   └── layout/                # Sidebar, Header
├── contexts/
│   ├── AuthContext.js         # Autenticação
│   └── ThemeContext.js        # Tema claro/escuro
└── lib/
    └── api.js                 # Cliente HTTP
```

### Niveis de Acesso

- **superadmin**: Acesso total, gerencia usuarios
- **admin**: Acesso a pedidos, clientes e produtos
- **vendedor**: Acesso a pedidos e clientes (proprios ou todos se pode_visualizar_todos)
- **visualizador**: Apenas visualizacao

### Versionamento

Ao implementar melhorias significativas, atualizar a versão nos arquivos:
- `frontend/package.json`
- `backend/package.json`
- `README.md`

Seguir padrão SemVer: MAJOR.MINOR.PATCH
