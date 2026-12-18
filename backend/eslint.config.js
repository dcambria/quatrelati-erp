// =====================================================
// ESLint (flat config) - backend
// O script `npm run lint` existia sem configuração e, no ESLint 9, saía com erro
// "couldn't find an eslint.config": nunca conferiu nada. Regras: recomendadas do ESLint.
// =====================================================
const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
    js.configs.recommended,
    {
        files: ['src/**/*.js'],
        languageOptions: {
            ecmaVersion: 2023,
            sourceType: 'commonjs',
            globals: { ...globals.node },
        },
        rules: {
            // `next` é obrigatório na assinatura do tratador de erro do Express (4 argumentos);
            // `catch (e)` sem uso é comum aqui e não esconde defeito.
            'no-unused-vars': ['error', { argsIgnorePattern: '^_|^next$', caughtErrors: 'none' }],
            // Os regex de sanitização removem caracteres de controle de propósito (contact.js)
            'no-control-regex': 'off',
        },
    },
];
