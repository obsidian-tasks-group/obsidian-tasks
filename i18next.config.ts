import { defineConfig } from 'i18next-cli';
import I18nextSveltePlugin from 'i18next-cli-plugin-svelte';

export default defineConfig({
    locales: [
        // Supported locales, in alphabetical order of the .json file names in src/i18n/locales/
        'be',
        'de',
        'en',
        'es',
        'fr',
        'ja',
        'ko',
        'pt',
        'pt_br',
        'ru',
        'tr',
        'uk',
        'vi',
        'zh_cn',
    ],
    plugins: [new I18nextSveltePlugin()],
    extract: {
        input: ['src/**/*.{ts,svelte}'],
        output: 'src/i18n/locales/{{language}}.json',
        defaultNS: 'translation',
        keySeparator: '.', // Use dots to represent nested keys
        nsSeparator: false,
        primaryLanguage: 'en',
        defaultValue: '',
        sort: true,
        indentation: 2,
        removeUnusedKeys: true,
    },
});
