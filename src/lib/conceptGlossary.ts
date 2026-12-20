export type ConceptCategory = 'control' | 'type' | 'io' | 'operator' | 'concept';

export interface ConceptEntry {
  term: string;
  title: string;
  category: ConceptCategory;
  short: string;
  example?: string;
}

export const CATEGORY_META: Record<
  ConceptCategory,
  { label: string; badgeClass: string; textClass: string; dotColor: string }
> = {
  control: {
    label: 'Control Flow',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
    textClass: 'll-term-control',
    dotColor: '#9333EA',
  },
  type: {
    label: 'Data Type / Storage',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
    textClass: 'll-term-type',
    dotColor: '#1D4ED8',
  },
  io: {
    label: 'I/O & Function',
    badgeClass: 'bg-teal-100 text-teal-800 border-teal-200',
    textClass: 'll-term-io',
    dotColor: '#0F766E',
  },
  operator: {
    label: 'Operator / Math',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    textClass: 'll-term-operator',
    dotColor: '#B45309',
  },
  concept: {
    label: 'Key Concept',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    textClass: 'll-term-concept',
    dotColor: '#047857',
  },
};

const RAW_ENTRIES: ConceptEntry[] = [
  // ── Control Flow (C keywords + English terms) ──
  { term: 'if', title: 'if statement', category: 'control', short: 'Runs a block of code only when its condition is true.', example: 'if (age >= 18) printf("Adult");' },
  { term: 'else if', title: 'else if branch', category: 'control', short: 'Checks another condition when the previous if was false.', example: 'else if (score >= 50) printf("Pass");' },
  { term: 'else', title: 'else branch', category: 'control', short: 'Fallback block that runs when all earlier if/else if checks fail.', example: 'else printf("Fail");' },
  { term: 'for', title: 'for loop', category: 'control', short: 'Repeats code a known number of times using start, condition, and update.', example: 'for (int i = 0; i < n; i++) { ... }' },
  { term: 'while', title: 'while loop', category: 'control', short: 'Keeps repeating as long as its condition stays true (checks first).', example: 'while (n > 0) { n /= 10; }' },
  { term: 'do', title: 'do-while loop', category: 'control', short: 'Runs the loop body at least once before checking the condition.', example: 'do { scanf("%d", &n); } while (n < 0);' },
  { term: 'switch', title: 'switch statement', category: 'control', short: 'Matches one variable against multiple fixed case values cleanly.', example: 'switch (day) { case 1: ... break; }' },
  { term: 'case', title: 'case label', category: 'control', short: 'Marks a specific matching value inside a switch block.', example: 'case 1: printf("Mon"); break;' },
  { term: 'default', title: 'default label', category: 'control', short: 'Runs in a switch block when no case matches.', example: 'default: printf("Invalid");' },
  { term: 'break', title: 'break keyword', category: 'control', short: 'Immediately exits the current loop or switch statement.', example: 'if (found) break;' },
  { term: 'continue', title: 'continue keyword', category: 'control', short: 'Skips the rest of this loop pass and jumps to the next iteration.', example: 'if (i % 2 == 0) continue;' },
  { term: 'return', title: 'return statement', category: 'control', short: 'Sends a value back from a function and stops that function.', example: 'return 0;' },
  { term: 'condition', title: 'Condition', category: 'control', short: 'A true/false test that decides which path or loop runs next.', example: 'n % 2 == 0' },
  { term: 'conditions', title: 'Conditions', category: 'control', short: 'True/false checks used inside if statements, diamonds, and loops.', example: 'x > 0 && x < 100' },
  { term: 'conditional', title: 'Conditional', category: 'control', short: 'Logic that chooses between different actions based on a test.', example: 'if / else or switch' },
  { term: 'loop', title: 'Loop', category: 'control', short: 'Repeats a sequence of steps automatically until a stopping rule is met.', example: 'for, while, do-while' },
  { term: 'loops', title: 'Loops', category: 'control', short: 'Structures that repeat instructions until a condition turns false.', example: 'for (i = 1; i <= 5; i++)' },
  { term: 'iteration', title: 'Iteration', category: 'control', short: 'One single pass through the body of a loop.', example: 'Pass 1: i = 0, Pass 2: i = 1' },
  { term: 'branch', title: 'Branch', category: 'control', short: 'A split in program flow (like Yes / No paths from a decision diamond).', example: 'Yes -> Even, No -> Odd' },
  { term: 'decision', title: 'Decision', category: 'control', short: 'A diamond block in a flowchart that asks a Yes/No question.', example: 'Is n > 0 ?' },

  // ── Data Types & Storage ──
  { term: 'int', title: 'int (integer)', category: 'type', short: 'Stores whole numbers with no decimal part (typically 4 bytes).', example: 'int count = 5;' },
  { term: 'float', title: 'float', category: 'type', short: 'Stores decimal (floating-point) numbers (~6–7 digits precision).', example: 'float price = 19.5f;' },
  { term: 'double', title: 'double', category: 'type', short: 'Stores higher-precision decimal numbers (~15 digits).', example: 'double pi = 3.14159265;' },
  { term: 'char', title: 'char (character)', category: 'type', short: 'Stores a single character inside single quotes.', example: "char grade = 'A';" },
  { term: 'void', title: 'void', category: 'type', short: 'Means "no value" — used for functions that return nothing.', example: 'void greet() { printf("Hi"); }' },
  { term: 'long', title: 'long integer', category: 'type', short: 'Stores larger whole numbers than standard int.', example: 'long fact = 1;' },
  { term: 'short', title: 'short integer', category: 'type', short: 'Stores smaller whole numbers using less memory.', example: 'short age = 18;' },
  { term: 'unsigned', title: 'unsigned', category: 'type', short: 'Allows only zero and positive values, doubling the positive range.', example: 'unsigned int n = 42;' },
  { term: 'const', title: 'const (constant)', category: 'type', short: 'Locks a variable so its value cannot be changed later.', example: 'const float TAX = 0.18;' },
  { term: 'bool', title: 'bool (boolean)', category: 'type', short: 'Holds a truth value: true (1) or false (0).', example: 'bool isPrime = true;' },
  { term: 'struct', title: 'struct', category: 'type', short: 'Groups several related variables of different types under one name.', example: 'struct Point { int x, y; };' },
  { term: 'array', title: 'Array', category: 'type', short: 'A numbered row of boxes storing multiple values of the same type (starts at index 0).', example: 'int a[3] = {10, 20, 30};' },
  { term: 'arrays', title: 'Arrays', category: 'type', short: 'Fixed-size ordered collections of same-type elements indexed from 0.', example: 'nums[0], nums[1], nums[2]' },
  { term: 'variable', title: 'Variable', category: 'type', short: 'A named box in memory that holds a value you can read or update.', example: 'int total = 0;' },
  { term: 'variables', title: 'Variables', category: 'type', short: 'Named storage slots in memory holding data that changes as code runs.', example: 'sum, count, temp' },
  { term: 'integer', title: 'Integer', category: 'type', short: 'A whole number (negative, zero, or positive) with no decimal digits.', example: '-3, 0, 42' },
  { term: 'integers', title: 'Integers', category: 'type', short: 'Whole numbers with no fractional part.', example: '5, 12, 100' },
  { term: 'digit', title: 'Digit', category: 'type', short: 'One single numeral from 0 to 9. Use n % 10 to peel off the last digit.', example: '472 % 10 == 2' },
  { term: 'digits', title: 'Digits', category: 'type', short: 'Individual 0–9 symbols inside a number, extracted with % 10 and / 10.', example: '123 -> 3, 2, 1' },
  { term: 'string', title: 'String', category: 'type', short: 'A sequence of characters stored inside double quotes.', example: '"Hello"' },
  { term: 'character', title: 'Character', category: 'type', short: 'A single letter, digit, or symbol stored in single quotes.', example: "'A', '7', '?'" },
  { term: 'memory', title: 'Memory (Stack)', category: 'type', short: 'Where your program stores active variables and their live values.', example: 'x -> 10, sum -> 25' },
  { term: 'index', title: 'Index', category: 'type', short: 'The position number of an item inside an array or loop (usually starts at 0).', example: 'arr[0] is the first item' },

  // ── I/O & Built-in Functions ──
  { term: 'printf', title: 'printf()', category: 'io', short: 'Prints text or variable values to the screen (stdout). %d prints int, %f float.', example: 'printf("Sum = %d\\n", sum);' },
  { term: 'scanf', title: 'scanf()', category: 'io', short: 'Reads input from the user into a variable. Remember & before variable names!', example: 'scanf("%d", &n);' },
  { term: 'puts', title: 'puts()', category: 'io', short: 'Prints a string followed automatically by a new line.', example: 'puts("Done");' },
  { term: 'getchar', title: 'getchar()', category: 'io', short: 'Reads a single character from standard input.', example: 'char c = getchar();' },
  { term: 'putchar', title: 'putchar()', category: 'io', short: 'Prints a single character to standard output.', example: "putchar('A');" },
  { term: 'main', title: 'main()', category: 'io', short: 'The starting point where every C program begins executing.', example: 'int main() { return 0; }' },
  { term: 'sqrt', title: 'sqrt()', category: 'io', short: 'Returns the square root of a number (from <math.h>).', example: 'sqrt(25) -> 5' },
  { term: 'pow', title: 'pow()', category: 'io', short: 'Raises a base to an exponent (from <math.h>).', example: 'pow(2, 3) -> 8' },
  { term: 'abs', title: 'abs()', category: 'io', short: 'Returns the non-negative (absolute) distance from zero.', example: 'abs(-7) -> 7' },
  { term: 'strlen', title: 'strlen()', category: 'io', short: 'Counts how many characters are in a C string (excluding \\0).', example: 'strlen("hi") -> 2' },
  { term: 'input', title: 'Input', category: 'io', short: 'Data given to your program (drawn as a parallelogram in flowcharts).', example: 'Read n' },
  { term: 'output', title: 'Output', category: 'io', short: 'Result printed or shown by your program (drawn as a parallelogram).', example: 'Print total' },
  { term: 'stdout', title: 'stdout', category: 'io', short: 'Standard output — the console screen where printf() prints results.', example: 'Total: 15' },
  { term: 'stdin', title: 'stdin', category: 'io', short: 'Standard input — the keyboard or input box read by scanf().', example: '12 5' },

  // ── Operators & Math ──
  { term: 'modulo', title: 'Modulo (%)', category: 'operator', short: 'Finds the remainder after dividing one whole number by another.', example: '17 % 5 == 2' },
  { term: 'remainder', title: 'Remainder (%)', category: 'operator', short: 'What is left over after division. Used for even/odd and peeling digits.', example: 'n % 2 == 0 means even' },
  { term: 'quotient', title: 'Quotient (/)', category: 'operator', short: 'The whole-number result of dividing two integers (decimals are dropped).', example: '17 / 5 == 3' },
  { term: 'divisible', title: 'Divisible', category: 'operator', short: 'Divides evenly with zero remainder (a % b == 0).', example: '12 % 4 == 0' },
  { term: 'increment', title: 'Increment (++)', category: 'operator', short: 'Adds 1 to a variable. Common for stepping loop counters.', example: 'i++ is like i = i + 1' },
  { term: 'decrement', title: 'Decrement (--)', category: 'operator', short: 'Subtracts 1 from a variable.', example: 'count--' },
  { term: 'average', title: 'Average', category: 'operator', short: 'Sum of all values divided by how many values there are.', example: 'avg = sum / (float)n;' },
  { term: 'percentage', title: 'Percentage', category: 'operator', short: 'Part divided by total, multiplied by 100.', example: '(marks / total) * 100' },
  { term: 'even', title: 'Even number', category: 'operator', short: 'Any integer divisible by 2 with remainder 0 (n % 2 == 0).', example: '-4, 0, 2, 8' },
  { term: 'odd', title: 'Odd number', category: 'operator', short: 'Any integer that leaves remainder 1 (or -1) when divided by 2.', example: '1, 3, 7, 15' },
  { term: '%', title: 'Modulo operator (%)', category: 'operator', short: 'Returns the remainder of integer division.', example: '10 % 3 == 1' },
  { term: '==', title: 'Equal to (==)', category: 'operator', short: 'Compares two values for equality. Don’t confuse with = (assignment)!', example: 'if (x == 5)' },
  { term: '!=', title: 'Not equal (!=)', category: 'operator', short: 'True when the left and right values are different.', example: 'while (n != 0)' },
  { term: '<=', title: 'Less than or equal (<=)', category: 'operator', short: 'True if the left side is smaller than or equal to the right.', example: 'i <= 10' },
  { term: '>=', title: 'Greater than or equal (>=)', category: 'operator', short: 'True if the left side is larger than or equal to the right.', example: 'marks >= 40' },
  { term: '&&', title: 'Logical AND (&&)', category: 'operator', short: 'True only when BOTH conditions are true.', example: 'a > 0 && b > 0' },
  { term: '||', title: 'Logical OR (||)', category: 'operator', short: 'True when AT LEAST ONE condition is true.', example: 'ch == \'a\' || ch == \'e\'' },
  { term: '++', title: 'Increment (++)', category: 'operator', short: 'Adds 1 to the variable.', example: 'i++' },
  { term: '--', title: 'Decrement (--)', category: 'operator', short: 'Subtracts 1 from the variable.', example: 'i--' },
  { term: '=', title: 'Assignment (=)', category: 'operator', short: 'Stores the value on the right inside the variable on the left.', example: 'sum = sum + n;' },
  { term: '&', title: 'Address-of (&)', category: 'operator', short: 'Gives the memory location of a variable (needed by scanf).', example: 'scanf("%d", &age);' },
  { term: 'sizeof', title: 'sizeof operator', category: 'operator', short: 'Tells you how many bytes of memory a type or variable uses.', example: 'sizeof(int) -> 4' },
  { term: '%d', title: '%d format specifier', category: 'operator', short: 'Placeholder in printf/scanf for a whole number (int).', example: 'printf("%d", n);' },
  { term: '%f', title: '%f format specifier', category: 'operator', short: 'Placeholder in printf/scanf for a decimal number (float).', example: 'printf("%.2f", avg);' },
  { term: '%c', title: '%c format specifier', category: 'operator', short: 'Placeholder in printf/scanf for a single character (char).', example: 'scanf(" %c", &ch);' },
  { term: '%s', title: '%s format specifier', category: 'operator', short: 'Placeholder in printf/scanf for a word/string.', example: 'printf("%s", name);' },

  // ── Key Algorithm & C Concepts ──
  { term: '#include', title: '#include directive', category: 'concept', short: 'Loads a standard library header before compiling so you can use its functions.', example: '#include <stdio.h>' },
  { term: 'stdio.h', title: 'stdio.h header', category: 'concept', short: 'Standard Input/Output library providing printf() and scanf().', example: '#include <stdio.h>' },
  { term: 'math.h', title: 'math.h header', category: 'concept', short: 'Math library providing sqrt(), pow(), ceil(), and floor().', example: '#include <math.h>' },
  { term: 'algorithm', title: 'Algorithm', category: 'concept', short: 'A clear, ordered recipe of steps that solves a problem from start to finish.', example: '1. Read n  2. Check n%2  3. Print' },
  { term: 'flowchart', title: 'Flowchart', category: 'concept', short: 'A visual diagram using standard shapes (oval, parallelogram, rectangle, diamond) and arrows.', example: 'Start → Read → Process → Stop' },
  { term: 'pseudocode', title: 'Pseudocode', category: 'concept', short: 'Plain-English step-by-step logic written before translating into C code.', example: 'IF n % 2 == 0 THEN PRINT Even' },
  { term: 'accumulator', title: 'Accumulator', category: 'concept', short: 'A variable (often sum = 0) that keeps collecting values inside a loop.', example: 'sum = sum + x;' },
  { term: 'counter', title: 'Counter', category: 'concept', short: 'A variable that tracks how many times an event or loop pass happens.', example: 'count = count + 1;' },
  { term: 'swap', title: 'Swap', category: 'concept', short: 'Exchanges the values of two variables, usually using a temporary box (temp).', example: 'temp = a; a = b; b = temp;' },
  { term: 'prime', title: 'Prime number', category: 'concept', short: 'An integer > 1 divisible only by 1 and itself.', example: '2, 3, 5, 7, 11' },
  { term: 'palindrome', title: 'Palindrome', category: 'concept', short: 'A number or word that reads the exact same forward and backward.', example: '121, 1331, "level"' },
  { term: 'factorial', title: 'Factorial (n!)', category: 'concept', short: 'Product of all positive whole numbers from 1 up to n (0! = 1).', example: '5! = 5×4×3×2×1 = 120' },
  { term: 'fibonacci', title: 'Fibonacci series', category: 'concept', short: 'Sequence where each number is the sum of the two before it.', example: '0, 1, 1, 2, 3, 5, 8...' },
  { term: 'reverse', title: 'Reverse', category: 'concept', short: 'Builds a number backward via rev = rev * 10 + (n % 10).', example: '123 -> 321' },
  { term: 'armstrong', title: 'Armstrong number', category: 'concept', short: 'Equals the sum of its digits each raised to the digit count.', example: '153 = 1³ + 5³ + 3³' },
  { term: 'gcd', title: 'GCD', category: 'concept', short: 'Greatest Common Divisor — largest positive integer dividing two numbers evenly.', example: 'GCD(12, 18) == 6' },
  { term: 'lcm', title: 'LCM', category: 'concept', short: 'Least Common Multiple — smallest positive number divisible by both.', example: 'LCM(4, 6) == 12' },
  { term: 'leap year', title: 'Leap year', category: 'concept', short: 'Divisible by 400, OR divisible by 4 and not by 100.', example: '2024 is leap; 1900 is not' },
  { term: 'dry run', title: 'Dry run', category: 'concept', short: 'Tracing code by hand step-by-step on small inputs to verify variable changes.', example: 'i=1, sum=1 → i=2, sum=3' },
  { term: 'edge case', title: 'Edge case', category: 'concept', short: 'An unusual or boundary input (like 0, negative, or empty) that breaks sloppy logic.', example: 'n = 0 in factorial or division' },
  { term: 'overflow', title: 'Overflow', category: 'concept', short: 'When a value becomes too big to fit in its variable type and wraps around.', example: 'Large factorial in int' },
  { term: 'sum', title: 'Sum (Accumulator)', category: 'operator', short: 'Running total built by adding values together, usually starting from 0.', example: 'sum = sum + num;' },
  { term: 'product', title: 'Product', category: 'operator', short: 'Result of multiplying numbers together. Initialize a product variable to 1 (not 0).', example: 'prod = prod * i;' },
  { term: 'flag', title: 'Flag variable', category: 'concept', short: 'A 0/1 variable used to remember whether a condition or event happened.', example: 'int isPrime = 1;' },
  { term: 'nested', title: 'Nested structure', category: 'control', short: 'One loop or if statement placed completely inside another.', example: 'for (i...) { for (j...) { } }' },
  { term: 'function', title: 'Function', category: 'io', short: 'A reusable named block of code that performs one specific task.', example: 'int add(int a, int b)' },
  { term: 'parameter', title: 'Parameter', category: 'type', short: 'An input variable listed in a function definition to receive values.', example: 'void greet(char name[])' },
  { term: 'operator', title: 'Operator', category: 'operator', short: 'A symbol that performs math, comparison, or logic on values.', example: '+, -, *, /, %, ==, &&' },
  { term: 'operators', title: 'Operators', category: 'operator', short: 'Symbols used to calculate (+, -, *, /, %), compare (==, <, >), or combine (&&, ||).', example: 'a % 2 == 0' },
  { term: 'expression', title: 'Expression', category: 'concept', short: 'A combination of values, variables, and operators that produces a single result.', example: '(a + b) / 2.0' },
  { term: 'syntax', title: 'Syntax', category: 'concept', short: 'The grammar rules of C (semicolons, braces, quotes, and spelling) required to compile.', example: 'Every statement ends with ;' },
  { term: 'semicolon', title: 'Semicolon (;)', category: 'concept', short: 'Marks the end of a C statement. Forgetting it causes a compile error.', example: 'int x = 5;' },
  { term: 'braces', title: 'Curly Braces { }', category: 'control', short: 'Group multiple statements together as one block for main, if, or loops.', example: 'if (x > 0) { ... }' },
  { term: 'header', title: 'Header File', category: 'concept', short: 'A .h file included with #include that gives access to built-in functions.', example: '#include <stdio.h>' },
  { term: 'compile', title: 'Compile', category: 'concept', short: 'Translates human-readable C code into instructions the computer can execute.', example: 'gcc main.c' },
  { term: 'pointer', title: 'Pointer', category: 'type', short: 'A variable that stores the memory address of another variable.', example: 'int *p = &x;' },
  { term: 'positive', title: 'Positive number', category: 'operator', short: 'Any number strictly greater than zero (n > 0).', example: '1, 7, 42' },
  { term: 'negative', title: 'Negative number', category: 'operator', short: 'Any number strictly less than zero (n < 0).', example: '-1, -15' },
  { term: 'vowel', title: 'Vowel', category: 'concept', short: 'One of the letters a, e, i, o, u (uppercase or lowercase).', example: "ch == 'a' || ch == 'e'" },
  { term: 'vowels', title: 'Vowels', category: 'concept', short: 'The letters A, E, I, O, U — check both cases or convert with tolower().', example: "tolower(ch)" },
  { term: 'consonant', title: 'Consonant', category: 'concept', short: 'Any alphabet letter that is not a vowel (a, e, i, o, u).', example: 'b, c, d, f, g' },
  { term: 'maximum', title: 'Maximum', category: 'operator', short: 'The largest value among a set of numbers — compare each against current max.', example: 'if (b > max) max = b;' },
  { term: 'minimum', title: 'Minimum', category: 'operator', short: 'The smallest value among a set of numbers — compare each against current min.', example: 'if (b < min) min = b;' },
  { term: 'factor', title: 'Factor (Divisor)', category: 'operator', short: 'A whole number that divides n evenly with remainder 0 (n % i == 0).', example: 'Factors of 6: 1, 2, 3, 6' },
  { term: 'factors', title: 'Factors (Divisors)', category: 'operator', short: 'All integers i from 1 to n where n % i == 0.', example: 'Factors of 10: 1, 2, 5, 10' },
  { term: 'power', title: 'Power (Exponent)', category: 'operator', short: 'Repeated multiplication of a base number by itself (or pow(a, b)).', example: '2^3 = 2 × 2 × 2 = 8' },
  { term: 'area', title: 'Area', category: 'operator', short: 'Space inside a 2D shape (e.g., rectangle: l × w, circle: π × r²).', example: 'area = 3.14159 * r * r;' },
  { term: 'perimeter', title: 'Perimeter', category: 'operator', short: 'Total distance around the outer boundary of a shape.', example: 'perimeter = 2 * (l + w);' },
  { term: 'interest', title: 'Simple Interest', category: 'operator', short: 'SI = (Principal × Rate × Time) / 100.', example: 'si = (p * r * t) / 100.0;' },
  { term: 'modulus', title: 'Modulus (%)', category: 'operator', short: 'Returns the remainder left after integer division.', example: '17 % 5 == 2' },
  { term: 'typecast', title: 'Type Casting', category: 'type', short: 'Temporarily converts a value from one data type to another.', example: '(float)sum / n' },
  { term: 'newline', title: 'Newline (\\n)', category: 'io', short: 'Escape sequence inside printf() that moves output to the next line.', example: 'printf("Hi\\n");' },
  { term: 'infinite', title: 'Infinite Loop', category: 'control', short: 'A loop whose condition never becomes false, so it runs forever unless stopped.', example: 'while (1) { ... }' },
];

export const CONCEPT_MAP: Map<string, ConceptEntry> = new Map(
  RAW_ENTRIES.map((e) => [e.term.toLowerCase(), e])
);

/** Look up a C token (case-sensitive for C symbols, case-insensitive for English words). */
export function lookupCodeConcept(token: string): ConceptEntry | null {
  const trimmed = token.trim();
  if (!trimmed) return null;
  if (CONCEPT_MAP.has(trimmed)) return CONCEPT_MAP.get(trimmed)!;
  const lower = trimmed.toLowerCase();
  if (CONCEPT_MAP.has(lower)) return CONCEPT_MAP.get(lower)!;
  if (lower === '<stdio.h>' || lower.includes('stdio.h')) return CONCEPT_MAP.get('stdio.h') || null;
  if (lower === '<math.h>' || lower.includes('math.h')) return CONCEPT_MAP.get('math.h') || null;
  return null;
}

// Build a single sorted regex for highlighting prose terms longest-first without breaking words.
const PROSE_TERMS = RAW_ENTRIES.filter(
  (e) =>
    // Avoid matching single-char symbols like "=" or "&" inside regular prose sentences
    /^[A-Za-z][A-Za-z0-9. _-]{1,}$/.test(e.term) || e.term.startsWith('%') || e.term.startsWith('#')
)
  .sort((a, b) => b.term.length - a.term.length)
  .map((e) => e.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

export const PROSE_TERM_REGEX = new RegExp(
  `(?<![A-Za-z0-9_])(${PROSE_TERMS.join('|')})(?![A-Za-z0-9_])`,
  'gi'
);
