# Python Programming Essentials — course notes

Learn to think like a programmer with Python: data types, control flow, functions, files and small projects.

## First steps

### Installing Python and running code
The interpreter runs a script file or an interactive session called the REPL.
- python script.py runs a file
- Use a virtual environment per project

### Numbers, strings and variables
Python is dynamically typed: a variable is a name bound to a value.
- f-strings format text neatly
- type() shows what you have

### Making decisions: if, elif, else
Indentation defines blocks, so consistent spacing is part of the syntax.
- Comparison operators return booleans
- Combine tests with and, or, not

## Collections and loops

### Lists, tuples and dictionaries
Lists are ordered and mutable, tuples are immutable, dictionaries map keys to values.
- Index from 0
- Dictionary lookups are fast

### for and while loops
Loop over any iterable with for; use while when the end depends on a condition.
- range() generates numbers
- break and continue control the loop

### List comprehensions
A comprehension builds a new list from an old one in a single readable line.
- Add an if clause to filter
- Do not nest more than two levels

## Functions and files

### Defining functions
Functions package behaviour; parameters go in, return values come out.
- Write a docstring
- Default arguments make calls shorter

### Reading and writing files
The with statement opens a file and closes it automatically, even after errors.
- Use encoding="utf-8"
- csv and json modules save time

### Project: expense tracker
Build a command-line tool that records expenses in a CSV file and prints monthly totals.
- Separate input, logic and output
- Validate user input


— StudyHall, Python Programming Essentials
