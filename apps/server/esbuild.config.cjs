// Bundles apps/server + libs/contracts into a single dist/apps/server/server.js.
// npm packages stay external (installed from the runtime `dependencies`); only
// first-party code is inlined.
const esbuild = require('esbuild');
const ts = require('typescript');
const { readFile } = require('node:fs/promises');
const { rmSync } = require('node:fs');
const { resolve } = require('node:path');

const workspaceRoot = resolve(__dirname, '..', '..');
const outfile = resolve(workspaceRoot, 'dist/apps/server/server.js');

// esbuild does not emit decorator metadata, which NestJS dependency injection
// relies on (e.g. GameGateway injects RoomsService/SpotifyService by type).
// Transpile every .ts file with the TypeScript compiler so `design:paramtypes`
// is emitted, then let esbuild bundle the resulting JS.
const decoratorMetadataPlugin = {
    name: 'tsc-decorator-metadata',
    setup(build) {
        build.onLoad({ filter: /\.ts$/ }, async (args) => {
            const source = await readFile(args.path, 'utf8');
            const { outputText } = ts.transpileModule(source, {
                fileName: args.path,
                compilerOptions: {
                    target: ts.ScriptTarget.ES2022,
                    // CommonJS so emitDecoratorMetadata's references to type-only imports
                    // (e.g. the ClientConfig interface) become property accesses on a
                    // require()'d module rather than named ESM imports; esbuild would
                    // otherwise reject the named import as having no matching export.
                    module: ts.ModuleKind.CommonJS,
                    experimentalDecorators: true,
                    emitDecoratorMetadata: true,
                    esModuleInterop: true,
                },
            });
            return { contents: outputText, loader: 'js' };
        });
    },
};

async function main() {
    const watch = process.argv.includes('--watch');
    rmSync(resolve(workspaceRoot, 'dist/apps/server'), { recursive: true, force: true });
    const options = {
        entryPoints: [resolve(__dirname, 'src/main.ts')],
        outfile,
        bundle: true,
        platform: 'node',
        target: 'node22',
        format: 'cjs',
        // Keep every npm package out of the bundle; they are installed at runtime
        // from the root `dependencies`. NestJS's own optional imports (microservices,
        // class-validator, class-transformer, …) are external too, so the build never
        // fails to resolve packages that are not installed.
        packages: 'external',
        tsconfig: resolve(__dirname, 'tsconfig.app.json'),
        sourcemap: true,
        plugins: [decoratorMetadataPlugin],
        logLevel: 'info',
    };
    if (watch) {
        const context = await esbuild.context(options);
        await context.watch();
    } else {
        await esbuild.build(options);
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
