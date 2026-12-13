export interface LangSpec {
  file: (src: string) => string;
  compile?: (file: string) => string;
  run: (file: string, memMb: number) => string;
  limitVirtualMemory: boolean;
  extraContainerMb: number;
  judge0Id: number;
}

/** Java: the file must be named after the public class (defaults to Main). */
const javaClass = (src: string) => src.match(/public\s+(?:final\s+)?class\s+([A-Za-z_]\w*)/)?.[1] ?? 'Main';

export const LANGS: Record<string, LangSpec> = {
  python: {
    file: () => 'main.py',
    compile: (f) => `python3 -I -B -m py_compile ${f}`,
    run: (f) => `python3 -I -B ${f}`,
    limitVirtualMemory: true,
    extraContainerMb: 64,
    judge0Id: 71,
  },
  c: {
    file: () => 'main.c',
    compile: (f) => `gcc -O2 -std=c17 -pipe -o main ${f} -lm`,
    run: () => './main',
    limitVirtualMemory: true,
    extraContainerMb: 256,
    judge0Id: 50,
  },
  cpp: {
    file: () => 'main.cpp',
    compile: (f) => `g++ -O2 -std=c++17 -pipe -o main ${f}`,
    run: () => './main',
    limitVirtualMemory: true,
    extraContainerMb: 384,
    judge0Id: 54,
  },
  java: {
    file: (src) => `${javaClass(src)}.java`,
    compile: (f) => `javac -J-Xmx256m -encoding UTF-8 ${f}`,
    run: (f, mem) => `java -Xmx${mem}m -Xss64m -XX:+UseSerialGC -XX:TieredStopAtLevel=1 ${f.replace(/\.java$/, '')}`,
    limitVirtualMemory: false,
    extraContainerMb: 384,
    judge0Id: 62,
  },
  javascript: {
    file: () => 'main.js',
    compile: (f) => `node --check ${f}`,
    run: (f, mem) => `node --max-old-space-size=${mem} ${f}`,
    limitVirtualMemory: false,
    extraContainerMb: 128,
    judge0Id: 63,
  },
};
