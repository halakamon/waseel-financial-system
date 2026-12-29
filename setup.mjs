// بيعدّل إعدادات المشروع الجديد. شغّليه مرة وحدة: node setup.mjs
import { readFileSync, writeFileSync, rmSync } from 'node:fs';

const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const save = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + '\n');

const pkg = read('package.json');
pkg.main = 'expo-router/entry';
save('package.json', pkg);

const app = read('app.json');
app.expo.scheme = app.expo.slug;
app.expo.plugins = [...new Set([...(app.expo.plugins ?? []), 'expo-router'])];
save('app.json', app);

rmSync('App.tsx', { force: true });
rmSync('index.ts', { force: true });
console.log('Done');
