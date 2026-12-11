# BIT_PAPEIS_DO_TIME — quem responde pelo quatrelati-erp

> **Documento interno · Bureau de Tecnologia (BIT BPO) · criado em 2026-12-10 · Autoria: Daniel Cambría**
>
> **Arquivo padrão BIT**: o time do projeto, seus IDs no ClickUp e o mapa de atribuições. As skills
> de ClickUp/pendências leem os papéis daqui, nunca os carregam embutidos.

## O time

| Pessoa | Papel | ClickUp | E-mail |
|---|---|---|---|
| **Daniel Cambría** | Dono do projeto — decide tudo (o ERP serve ao pai dele, responsável pelas vendas) | `3064613` | daniel.cambria@bureau-it.com |
| **Dani BIT-AI** | Executor IA do Daniel (Claude Code) | `118117013` | bit-ai@bit-bpo.com |

**O executor IA:** tarefa que a IA executa vai para o executor IA de quem responde pela frente,
nunca para uma pessoa que não vai executá-la.

## O mapa

| Frente | Quem decide | Quem executa | O que inclui |
|---|---|---|---|
| **ERP** (sem tag de gate) | **Daniel Cambría** | **Dani BIT-AI** | Backend, frontend, banco e login do ERP |

- **A infraestrutura é do bit-infra** (compose de produção, tunnel, DNS, backup, segredos): pedido à
  sessão de lá, nunca edição daqui.
- **O bit-auth** cadastra o client e as contas; o ERP só consome o `@bureau/auth-rp`.
- **No `Dono:` da linha, o nome inteiro**, como está na tabela: "Dani" é começo de Daniel Cambría e
  de Dani BIT-AI, e o sync não resolve nome ambíguo.
