# Coding Standards: TypeScript

These rules apply to all TypeScript code in this repository. If something isn't
covered here, follow the [Google TypeScript Style Guide](https://google.github.io/styleguide/tsguide.html).

## Formatting

- **Indentation:** 4 spaces, no tabs.
- **Line length:** no hard limit. Break long lines where that reads better.
  Prettier is set to 120 columns as a soft guide.
- **Quotes:** single quotes. Use template literals for interpolation.
- **Semicolons:** always.
- **Trailing commas:** in every multi-line array, object, parameter list and import.
- **Spaces inside braces:** `import { Logger } from './logger';`,
  `const { value } = reading;`, `{ a: 1 }`.
- **Braces:** the opening brace goes on the same line (`if (x) {`, `class Foo {`).
- **Arrow functions:** always put parentheses around parameters: `(x) => x * 2`.

## Braces and guard clauses

Braces are required on every `if`, `else`, `for`, `while` and `do`.

The one exception is a **guard clause**: a single `return`, `break`, `continue`
or `throw` that leaves early. A guard may drop its braces, but then it must sit
on the **same line** as its condition:

```ts
if (readings.length === 0) return 0;             // good
if (!user) throw new Error('user is required');  // good

if (readings.length === 0)                       // bad: braceless body on the next line
    return 0;
```

A guard with more than one statement uses braces as normal.

## Vertical spacing

Code should be spacious:

- Put **a blank line after a group of guard clauses**, to separate them from the
  main body of the function.
- Separate logical steps inside a function with a blank line.
- Put one blank line between functions, methods and top-level declarations.
- Never put more than one blank line in a row.

## Naming

| Kind                                         | Style              | Example               |
|----------------------------------------------|--------------------|-----------------------|
| Classes, interfaces, types, enums            | `PascalCase` (no `I` prefix on interfaces) | `SensorReading` |
| Functions, methods, variables, parameters    | `camelCase`        | `pushReading()`       |
| Module-level constants and enum members      | `UPPER_SNAKE_CASE` | `DEFAULT_CAPACITY`    |
| Private class members                        | `#camelCase`       | `#readings`           |
| Type parameters                              | `T`, or `PascalCase` | `TValue`            |
| Files                                        | `kebab-case`       | `sensor-buffer.ts`    |

Treat acronyms as words: `loadHttpUrl`, not `loadHTTPURL`.

## Language rules

- **Exports:** named exports only. Never `export default`.
- **Imports:** ES module `import`/`export` only. No `require`, no `namespace`.
- **Variables:** `const` by default, `let` only when the variable is reassigned,
  never `var`.
- **Private members:** use `#private` fields and methods. Constructor parameter
  properties (`private readonly logger: Logger`) are the exception, since they
  have no `#` form.
- **Types:** never use `any`. Use `unknown` and narrow it. Give exported
  functions explicit return types.
- Prefer `interface` for object shapes and `type` for unions and other aliases.
- Use `readonly` for properties that are never reassigned.
- Use `===` and `!==`, never `==` or `!=`.
- Use `?.` and `??` instead of manual `null`/`undefined` checks.
- Don't use `!` non-null assertions unless you can explain why the value can't be null.
- Throw only `Error` objects or their subclasses.

## Comments

- Use `/** JSDoc */` on exported functions, classes and their public members.
  Don't repeat type information that TypeScript already shows.
- Use `//` for comments inside code.

## Example

```ts
import { Logger } from './logger';

const DEFAULT_CAPACITY = 1024;

export interface SensorReading {
    readonly timestamp: number;
    value: number;
}

/** Fixed-capacity buffer of sensor readings. */
export class SensorBuffer {
    #readings: SensorReading[] = [];

    constructor(
        private readonly capacity = DEFAULT_CAPACITY,
        private readonly logger?: Logger,
    ) {}

    /** Appends a reading. Returns false if the buffer is full. */
    push(reading: SensorReading): boolean {
        if (this.#readings.length >= this.capacity) {
            this.logger?.warn('buffer full');
            return false;
        }

        this.#readings.push(reading);
        return true;
    }

    /** Returns the mean value, or 0 if the buffer is empty. */
    average(): number {
        if (this.#readings.length === 0) return 0;

        const sum = this.#readings.reduce((acc, { value }) => acc + value, 0);

        return sum / this.#readings.length;
    }
}
```

The guard in `push` keeps its braces because its body has two statements.

## Formatter

Use Prettier with this `.prettierrc.json`. It cannot add the blank line after
guard clauses, so add that by hand. With ESLint, set `curly: ['error', 'multi-line']`
so braceless guards are allowed only when they fit on one line.

```json
{
  "tabWidth": 4,
  "useTabs": false,
  "printWidth": 120,
  "singleQuote": true,
  "semi": true,
  "trailingComma": "all",
  "bracketSpacing": true,
  "arrowParens": "always"
}
```
