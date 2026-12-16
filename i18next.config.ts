import { defineConfig } from 'i18next-cli';
import I18nextSveltePlugin from 'i18next-cli-plugin-svelte';

export default defineConfig({
    locales: ['be', 'de', 'en', 'es', 'fr', 'ja', 'ko', 'pt_br', 'ru', 'tr', 'uk', 'vi', 'zh_cn'],
    plugins: [new I18nextSveltePlugin()],
    extract: {
        input: ['src/**/*.{ts,svelte}'],
        output: 'src/i18n/locales/{{language}}.json',
        defaultNS: 'translation',
        keySeparator: '.',
        nsSeparator: false,
        primaryLanguage: 'en',
        defaultValue: (key) => key,
        sort: true,
        indentation: 2,
        removeUnusedKeys: true,
    },
});
