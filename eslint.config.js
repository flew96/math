// Проверка кода: npm run lint. Только правила, которые ловят ошибки, — стиль записи не трогаем.
import js from '@eslint/js';
import globals from 'globals';

export default [
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser } },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
      eqeqeq: ['error', 'smart'],
      'no-cond-assign': ['error', 'except-parens'],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    // текст для пользователя без метки tx остался бы русским и на английских страницах
    files: ['src/**'],
    ignores: ['src/en.js'],
    rules: {
      'no-restricted-syntax': ['error', ...[
        ':not(CallExpression[callee.object.name="console"]) > Literal[value=/[а-яё]/i]',
        ':not(TaggedTemplateExpression[tag.name="tx"], CallExpression[callee.object.name="console"]) > TemplateLiteral > TemplateElement[value.raw=/[а-яё]/i]',
      ].map((selector) => ({ selector, message: 'Русский текст — через tx`…` (src/i18n.js), перевод — в src/en.js.' }))],
    },
  },
  { files: ['server.mjs', 'scripts/**', 'tests/**', 'eslint.config.js'], languageOptions: { globals: { ...globals.node } } },
];
