/* Extra demo question bank — coding questions carry public + hidden test cases and a model answer.
   Expected outputs were produced by running each reference solution (generated, do not edit by hand). */
export const EXTRA_QUESTIONS: any[] = [
 {
  "type": "CODING",
  "title": "Reverse a String",
  "body": "Read a line of text and print it reversed.",
  "subject": "Python Programming",
  "bank": "Python Programming",
  "topic": "Strings",
  "unit": "Unit 2",
  "difficulty": "EASY",
  "marks": 3,
  "answer": {
   "explanation": "Slicing with step -1 reverses a string: s[::-1]."
  },
  "coding": {
   "languages": [
    "python",
    "c",
    "cpp",
    "java",
    "javascript"
   ],
   "inputFormat": "One line of text",
   "outputFormat": "The reversed text",
   "constraints": "1 ≤ length ≤ 1000",
   "timeLimitMs": 2000,
   "memoryMb": 128,
   "starterCode": {
    "python": "s = input()\n# print the reversed string\n"
   },
   "referenceSolution": {
    "language": "python",
    "source": "s = input()\nprint(s[::-1])"
   },
   "testCases": [
    {
     "input": "hello",
     "expectedOutput": "olleh",
     "hidden": false
    },
    {
     "input": "AITR Indore",
     "expectedOutput": "erodnI RTIA",
     "hidden": false
    },
    {
     "input": "racecar",
     "expectedOutput": "racecar",
     "hidden": true
    },
    {
     "input": "a",
     "expectedOutput": "a",
     "hidden": true
    },
    {
     "input": "Python 3.12",
     "expectedOutput": "21.3 nohtyP",
     "hidden": true
    }
   ]
  }
 },
 {
  "type": "CODING",
  "title": "Prime or Not",
  "body": "Read an integer N and print YES if it is a prime number, otherwise NO.",
  "subject": "Python Programming",
  "bank": "Python Programming",
  "topic": "Loops",
  "unit": "Unit 2",
  "difficulty": "EASY",
  "marks": 4,
  "answer": {
   "explanation": "Check divisors only up to √N; 1 is not prime."
  },
  "coding": {
   "languages": [
    "python",
    "c",
    "cpp",
    "java",
    "javascript"
   ],
   "inputFormat": "A single integer N",
   "outputFormat": "YES or NO",
   "constraints": "1 ≤ N ≤ 10^9",
   "timeLimitMs": 2000,
   "memoryMb": 128,
   "starterCode": {
    "python": "n = int(input())\n"
   },
   "referenceSolution": {
    "language": "python",
    "source": "n = int(input())\nok = n > 1 and all(n % d for d in range(2, int(n ** 0.5) + 1))\nprint('YES' if ok else 'NO')"
   },
   "testCases": [
    {
     "input": "7",
     "expectedOutput": "YES",
     "hidden": false
    },
    {
     "input": "1",
     "expectedOutput": "NO",
     "hidden": false
    },
    {
     "input": "2",
     "expectedOutput": "YES",
     "hidden": true
    },
    {
     "input": "97",
     "expectedOutput": "YES",
     "hidden": true
    },
    {
     "input": "100",
     "expectedOutput": "NO",
     "hidden": true
    },
    {
     "input": "7919",
     "expectedOutput": "YES",
     "hidden": true
    }
   ]
  }
 },
 {
  "type": "CODING",
  "title": "N-th Fibonacci Number",
  "body": "Print the N-th Fibonacci number where F(1) = 1 and F(2) = 1.",
  "subject": "Python Programming",
  "bank": "Python Programming",
  "topic": "Recursion & DP",
  "unit": "Unit 3",
  "difficulty": "MEDIUM",
  "marks": 5,
  "answer": {
   "explanation": "Iterate with two variables (O(N)); recursion without memoisation is too slow for N = 90."
  },
  "coding": {
   "languages": [
    "python",
    "c",
    "cpp",
    "java",
    "javascript"
   ],
   "inputFormat": "A single integer N",
   "outputFormat": "F(N)",
   "constraints": "1 ≤ N ≤ 90",
   "timeLimitMs": 2000,
   "memoryMb": 128,
   "starterCode": {},
   "referenceSolution": {
    "language": "python",
    "source": "n = int(input())\na, b = 1, 1\nfor _ in range(n - 1):\n    a, b = b, a + b\nprint(a)"
   },
   "testCases": [
    {
     "input": "1",
     "expectedOutput": "1",
     "hidden": false
    },
    {
     "input": "2",
     "expectedOutput": "1",
     "hidden": false
    },
    {
     "input": "10",
     "expectedOutput": "55",
     "hidden": true
    },
    {
     "input": "50",
     "expectedOutput": "12586269025",
     "hidden": true
    },
    {
     "input": "90",
     "expectedOutput": "2880067194370816120",
     "hidden": true
    }
   ]
  }
 },
 {
  "type": "CODING",
  "title": "Count the Vowels",
  "body": "Read a line and print how many vowels (a, e, i, o, u — upper or lower case) it contains.",
  "subject": "Python Programming",
  "bank": "Python Programming",
  "topic": "Strings",
  "unit": "Unit 2",
  "difficulty": "EASY",
  "marks": 3,
  "answer": {
   "explanation": "Count characters that belong to the vowel set, ignoring case."
  },
  "coding": {
   "languages": [
    "python",
    "c",
    "cpp",
    "java",
    "javascript"
   ],
   "inputFormat": "One line of text",
   "outputFormat": "Number of vowels",
   "constraints": "1 ≤ length ≤ 10^4",
   "timeLimitMs": 2000,
   "memoryMb": 128,
   "starterCode": {},
   "referenceSolution": {
    "language": "python",
    "source": "s = input()\nprint(sum(ch in 'aeiouAEIOU' for ch in s))"
   },
   "testCases": [
    {
     "input": "Acropolis Institute",
     "expectedOutput": "8",
     "hidden": false
    },
    {
     "input": "xyz",
     "expectedOutput": "0",
     "hidden": false
    },
    {
     "input": "AEIOU aeiou",
     "expectedOutput": "10",
     "hidden": true
    },
    {
     "input": "Geeks of Gurukul",
     "expectedOutput": "6",
     "hidden": true
    }
   ]
  }
 },
 {
  "type": "CODING",
  "title": "Second Largest Distinct Number",
  "body": "Read N and then N integers. Print the second largest DISTINCT value, or -1 if it does not exist.",
  "subject": "Python Programming",
  "bank": "Python Programming",
  "topic": "Lists",
  "unit": "Unit 2",
  "difficulty": "MEDIUM",
  "marks": 5,
  "answer": {
   "explanation": "Remove duplicates with set(), sort descending and take index 1."
  },
  "coding": {
   "languages": [
    "python",
    "c",
    "cpp",
    "java",
    "javascript"
   ],
   "inputFormat": "Line 1: N\nLine 2: N integers",
   "outputFormat": "Second largest distinct value or -1",
   "constraints": "1 ≤ N ≤ 10^5",
   "timeLimitMs": 2000,
   "memoryMb": 128,
   "starterCode": {},
   "referenceSolution": {
    "language": "python",
    "source": "n = int(input())\nvals = sorted(set(map(int, input().split())), reverse=True)\nprint(vals[1] if len(vals) > 1 else -1)"
   },
   "testCases": [
    {
     "input": "5\n4 1 9 7 9",
     "expectedOutput": "7",
     "hidden": false
    },
    {
     "input": "3\n5 5 5",
     "expectedOutput": "-1",
     "hidden": false
    },
    {
     "input": "4\n-2 -8 -2 -5",
     "expectedOutput": "-5",
     "hidden": true
    },
    {
     "input": "2\n10 3",
     "expectedOutput": "3",
     "hidden": true
    },
    {
     "input": "1\n42",
     "expectedOutput": "-1",
     "hidden": true
    }
   ]
  }
 },
 {
  "type": "CODING",
  "title": "Palindrome Number",
  "body": "Read a non-negative integer and print YES if it reads the same backwards, otherwise NO.",
  "subject": "Python Programming",
  "bank": "Python Programming",
  "topic": "Loops",
  "unit": "Unit 2",
  "difficulty": "EASY",
  "marks": 3,
  "answer": {
   "explanation": ""
  },
  "coding": {
   "languages": [
    "python",
    "c",
    "cpp",
    "java",
    "javascript"
   ],
   "inputFormat": "A non-negative integer",
   "outputFormat": "YES or NO",
   "constraints": "0 ≤ N ≤ 10^18",
   "timeLimitMs": 2000,
   "memoryMb": 128,
   "starterCode": {},
   "referenceSolution": {
    "language": "python",
    "source": "s = input().strip()\nprint('YES' if s == s[::-1] else 'NO')"
   },
   "testCases": [
    {
     "input": "121",
     "expectedOutput": "YES",
     "hidden": false
    },
    {
     "input": "123",
     "expectedOutput": "NO",
     "hidden": false
    },
    {
     "input": "0",
     "expectedOutput": "YES",
     "hidden": true
    },
    {
     "input": "1001",
     "expectedOutput": "YES",
     "hidden": true
    },
    {
     "input": "10",
     "expectedOutput": "NO",
     "hidden": true
    }
   ]
  }
 },
 {
  "type": "CODING",
  "title": "Matrix Transpose",
  "body": "Read R and C, then R rows of C integers. Print the transpose (C rows of R integers, space-separated).",
  "subject": "Python Programming",
  "bank": "Python Programming",
  "topic": "2-D Lists",
  "unit": "Unit 4",
  "difficulty": "MEDIUM",
  "marks": 5,
  "answer": {
   "explanation": "Element (i, j) moves to (j, i)."
  },
  "coding": {
   "languages": [
    "python",
    "c",
    "cpp",
    "java",
    "javascript"
   ],
   "inputFormat": "Line 1: R C\nNext R lines: C integers",
   "outputFormat": "C lines of R integers",
   "constraints": "1 ≤ R, C ≤ 100",
   "timeLimitMs": 2000,
   "memoryMb": 128,
   "starterCode": {},
   "referenceSolution": {
    "language": "python",
    "source": "r, c = map(int, input().split())\nm = [input().split() for _ in range(r)]\nfor j in range(c):\n    print(' '.join(m[i][j] for i in range(r)))"
   },
   "testCases": [
    {
     "input": "2 3\n1 2 3\n4 5 6",
     "expectedOutput": "1 4\n2 5\n3 6",
     "hidden": false
    },
    {
     "input": "1 1\n7",
     "expectedOutput": "7",
     "hidden": false
    },
    {
     "input": "3 2\n1 2\n3 4\n5 6",
     "expectedOutput": "1 3 5\n2 4 6",
     "hidden": true
    }
   ]
  }
 },
 {
  "type": "CODING",
  "title": "Word Frequency",
  "body": "Read a line of lowercase words separated by spaces. Print each distinct word and its count as \"word count\", in alphabetical order, one per line.",
  "subject": "Python Programming",
  "bank": "Python Programming",
  "topic": "Dictionaries",
  "unit": "Unit 4",
  "difficulty": "MEDIUM",
  "marks": 5,
  "answer": {
   "explanation": "Count with a dictionary (Counter), then print keys in sorted order."
  },
  "coding": {
   "languages": [
    "python",
    "c",
    "cpp",
    "java",
    "javascript"
   ],
   "inputFormat": "One line of words",
   "outputFormat": "word count lines, alphabetical",
   "constraints": "1 ≤ words ≤ 10^4",
   "timeLimitMs": 2000,
   "memoryMb": 128,
   "starterCode": {},
   "referenceSolution": {
    "language": "python",
    "source": "from collections import Counter\nc = Counter(input().split())\nfor w in sorted(c):\n    print(w, c[w])"
   },
   "testCases": [
    {
     "input": "to be or not to be",
     "expectedOutput": "be 2\nnot 1\nor 1\nto 2",
     "hidden": false
    },
    {
     "input": "aitr aitr gog",
     "expectedOutput": "aitr 2\ngog 1",
     "hidden": false
    },
    {
     "input": "a",
     "expectedOutput": "a 1",
     "hidden": true
    },
    {
     "input": "data structures and data",
     "expectedOutput": "and 1\ndata 2\nstructures 1",
     "hidden": true
    }
   ]
  }
 },
 {
  "type": "CODING",
  "title": "Balanced Brackets",
  "body": "Read a string of brackets ()[]{} and print YES if every bracket is closed in the correct order, otherwise NO.",
  "subject": "Data Structures",
  "bank": "Data Structures",
  "topic": "Stacks",
  "unit": "Unit 4",
  "difficulty": "MEDIUM",
  "marks": 6,
  "answer": {
   "explanation": "Push opening brackets on a stack; each closing bracket must match the top."
  },
  "coding": {
   "languages": [
    "python",
    "c",
    "cpp",
    "java",
    "javascript"
   ],
   "inputFormat": "One line of brackets",
   "outputFormat": "YES or NO",
   "constraints": "1 ≤ length ≤ 10^5",
   "timeLimitMs": 2000,
   "memoryMb": 128,
   "starterCode": {},
   "referenceSolution": {
    "language": "python",
    "source": "s = input().strip()\npairs = {')': '(', ']': '[', '}': '{'}\nst = []\nok = True\nfor ch in s:\n    if ch in '([{':\n        st.append(ch)\n    elif not st or st.pop() != pairs[ch]:\n        ok = False\n        break\nprint('YES' if ok and not st else 'NO')"
   },
   "testCases": [
    {
     "input": "([]{})",
     "expectedOutput": "YES",
     "hidden": false
    },
    {
     "input": "([)]",
     "expectedOutput": "NO",
     "hidden": false
    },
    {
     "input": "((",
     "expectedOutput": "NO",
     "hidden": true
    },
    {
     "input": "{[()()]}",
     "expectedOutput": "YES",
     "hidden": true
    },
    {
     "input": ")(",
     "expectedOutput": "NO",
     "hidden": true
    }
   ]
  }
 },
 {
  "type": "DEBUGGING",
  "title": "Fix: Maximum of a List",
  "body": "The program should print the largest of N integers but fails for all-negative input. Fix it.",
  "subject": "Python Programming",
  "bank": "Python Programming",
  "topic": "Lists",
  "unit": "Unit 2",
  "difficulty": "EASY",
  "marks": 4,
  "answer": {
   "explanation": "best must start from the first element, not 0, otherwise negative lists print 0."
  },
  "coding": {
   "languages": [
    "python"
   ],
   "inputFormat": "Line 1: N\nLine 2: N integers",
   "outputFormat": "The maximum",
   "constraints": "1 ≤ N ≤ 10^5",
   "timeLimitMs": 2000,
   "memoryMb": 128,
   "starterCode": {
    "python": "n = int(input())\nnums = list(map(int, input().split()))\nbest = 0\nfor x in nums:\n    if x > best:\n        best = x\nprint(best)\n"
   },
   "referenceSolution": {
    "language": "python",
    "source": "n = int(input())\nnums = list(map(int, input().split()))\nbest = nums[0]\nfor x in nums:\n    if x > best:\n        best = x\nprint(best)"
   },
   "testCases": [
    {
     "input": "4\n3 9 2 5",
     "expectedOutput": "9",
     "hidden": false
    },
    {
     "input": "3\n-4 -1 -9",
     "expectedOutput": "-1",
     "hidden": true
    },
    {
     "input": "1\n-100",
     "expectedOutput": "-100",
     "hidden": true
    },
    {
     "input": "5\n0 0 0 0 0",
     "expectedOutput": "0",
     "hidden": true
    }
   ]
  }
 },
 {
  "type": "CODE_COMPLETION",
  "title": "Complete Binary Search",
  "body": "Complete the function so the program prints the index of the target in the sorted list, or -1 if absent.",
  "subject": "Data Structures",
  "bank": "Data Structures",
  "topic": "Searching",
  "unit": "Unit 5",
  "difficulty": "MEDIUM",
  "marks": 6,
  "answer": {
   "explanation": "Halve the search range each step: O(log N)."
  },
  "coding": {
   "languages": [
    "python"
   ],
   "inputFormat": "Line 1: N\nLine 2: N sorted integers\nLine 3: target",
   "outputFormat": "Index (0-based) or -1",
   "constraints": "1 ≤ N ≤ 10^5",
   "timeLimitMs": 2000,
   "memoryMb": 128,
   "starterCode": {
    "python": "def search(a, t):\n    lo, hi = 0, len(a) - 1\n    # TODO: complete the binary search loop\n    return -1\n\nn = int(input())\na = list(map(int, input().split()))\nt = int(input())\nprint(search(a, t))\n"
   },
   "referenceSolution": {
    "language": "python",
    "source": "def search(a, t):\n    lo, hi = 0, len(a) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if a[mid] == t:\n            return mid\n        if a[mid] < t:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1\n\nn = int(input())\na = list(map(int, input().split()))\nt = int(input())\nprint(search(a, t))"
   },
   "testCases": [
    {
     "input": "5\n1 3 5 7 9\n7",
     "expectedOutput": "3",
     "hidden": false
    },
    {
     "input": "5\n1 3 5 7 9\n4",
     "expectedOutput": "-1",
     "hidden": false
    },
    {
     "input": "1\n10\n10",
     "expectedOutput": "0",
     "hidden": true
    },
    {
     "input": "6\n2 4 6 8 10 12\n2",
     "expectedOutput": "0",
     "hidden": true
    }
   ]
  }
 },
 {
  "type": "CODING",
  "title": "GCD and LCM",
  "body": "Read two positive integers A and B. Print their GCD and LCM separated by a space.",
  "subject": "Python Programming",
  "bank": "Python Programming",
  "topic": "Functions",
  "unit": "Unit 3",
  "difficulty": "EASY",
  "marks": 4,
  "answer": {
   "explanation": "LCM = A × B ÷ GCD."
  },
  "coding": {
   "languages": [
    "python",
    "c",
    "cpp",
    "java",
    "javascript"
   ],
   "inputFormat": "A B",
   "outputFormat": "GCD LCM",
   "constraints": "1 ≤ A, B ≤ 10^9",
   "timeLimitMs": 2000,
   "memoryMb": 128,
   "starterCode": {},
   "referenceSolution": {
    "language": "python",
    "source": "from math import gcd\na, b = map(int, input().split())\ng = gcd(a, b)\nprint(g, a * b // g)"
   },
   "testCases": [
    {
     "input": "12 18",
     "expectedOutput": "6 36",
     "hidden": false
    },
    {
     "input": "7 13",
     "expectedOutput": "1 91",
     "hidden": false
    },
    {
     "input": "100 75",
     "expectedOutput": "25 300",
     "hidden": true
    },
    {
     "input": "1 1",
     "expectedOutput": "1 1",
     "hidden": true
    }
   ]
  }
 },
 {
  "type": "SQL",
  "title": "Department-wise Average Salary",
  "body": "Table employees(name, dept, salary). Return dept and the average salary as avg_salary, highest average first.",
  "subject": "Database Management Systems",
  "bank": "DBMS",
  "topic": "GROUP BY",
  "unit": "Unit 3",
  "difficulty": "MEDIUM",
  "marks": 4,
  "answer": {
   "sqlSetup": "CREATE TABLE employees(name TEXT, dept TEXT, salary INTEGER);\nINSERT INTO employees VALUES ('Asha','CSE',72000),('Ravi','IT',58000),('Neha','CSE',81000),('Om','ME',50000),('Isha','IT',64000);",
   "referenceQuery": "SELECT dept, AVG(salary) AS avg_salary FROM employees GROUP BY dept ORDER BY avg_salary DESC;",
   "explanation": "GROUP BY dept with AVG(), then ORDER BY the alias descending."
  }
 },
 {
  "type": "OUTPUT_PREDICTION",
  "title": "Predict the output (list slicing)",
  "body": "nums = [10, 20, 30, 40, 50]\nprint(nums[1:4:2])",
  "subject": "Python Programming",
  "bank": "Python Programming",
  "topic": "Lists",
  "unit": "Unit 2",
  "difficulty": "EASY",
  "marks": 2,
  "answer": {
   "value": "[20, 40]",
   "explanation": "Start at index 1, stop before 4, step 2 → indexes 1 and 3."
  }
 },
 {
  "type": "OUTPUT_PREDICTION",
  "title": "Predict the output (dictionary)",
  "body": "d = {'a': 1, 'b': 2}\nd['a'] += 5\nprint(sum(d.values()))",
  "subject": "Python Programming",
  "bank": "Python Programming",
  "topic": "Dictionaries",
  "unit": "Unit 4",
  "difficulty": "EASY",
  "marks": 2,
  "answer": {
   "value": "8",
   "explanation": "a becomes 6; 6 + 2 = 8."
  }
 },
 {
  "type": "INTEGER",
  "title": "How many comparisons does binary search need, at most, for a sorted list of 1024 elements?",
  "subject": "Data Structures",
  "bank": "Data Structures",
  "topic": "Searching",
  "unit": "Unit 5",
  "difficulty": "MEDIUM",
  "marks": 2,
  "answer": {
   "value": "11",
   "alternatives": [
    "10"
   ],
   "explanation": "⌊log2 1024⌋ + 1 = 11 (10 is also accepted for the halving count)."
  }
 },
 {
  "type": "FILL_BLANK",
  "title": "The time complexity of binary search is O(____).",
  "subject": "Data Structures",
  "bank": "Data Structures",
  "topic": "Searching",
  "unit": "Unit 5",
  "difficulty": "EASY",
  "marks": 1,
  "answer": {
   "value": "log n",
   "alternatives": [
    "logn",
    "log(n)",
    "log N"
   ],
   "explanation": "Each step halves the search space."
  }
 },
 {
  "type": "MULTI_BLANK",
  "title": "In SQL, ____ filters rows before grouping and ____ filters groups after grouping.",
  "subject": "Database Management Systems",
  "bank": "DBMS",
  "topic": "GROUP BY",
  "unit": "Unit 3",
  "difficulty": "MEDIUM",
  "marks": 2,
  "answer": {
   "blanks": [
    {
     "accepted": [
      "WHERE",
      "where"
     ]
    },
    {
     "accepted": [
      "HAVING",
      "having"
     ]
    }
   ],
   "partialMarks": true,
   "explanation": "WHERE works on rows, HAVING on groups."
  }
 },
 {
  "type": "SHORT_ANSWER",
  "title": "What is a stack? Give one real use of a stack in programming.",
  "subject": "Data Structures",
  "bank": "Data Structures",
  "topic": "Stacks",
  "unit": "Unit 4",
  "difficulty": "EASY",
  "marks": 3,
  "answer": {
   "modelAnswer": "A stack is a LIFO (last in, first out) structure with push and pop at one end. Uses: function call stack, undo, bracket matching, expression evaluation.",
   "rubric": "1 mark LIFO, 1 mark push/pop, 1 mark a correct use"
  }
 }
];
