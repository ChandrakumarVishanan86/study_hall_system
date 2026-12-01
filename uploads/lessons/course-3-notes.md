# Database Design with MySQL — course notes

Model data properly, write confident SQL and understand keys, joins and normalisation.

## Modelling data

### Entities, attributes and relationships
An ER diagram shows the things you store and how they relate before any table exists.
- One-to-many is the most common relationship
- Resolve many-to-many with a link table

### Primary and foreign keys
A primary key identifies a row; a foreign key points to a row in another table.
- Keys enforce integrity
- Choose stable, meaningful keys

### Normalisation to 3NF
Remove repeating groups and dependencies on non-key columns to avoid update anomalies.
- 1NF: atomic values
- 3NF: no transitive dependencies

## SQL essentials

### SELECT, WHERE and ORDER BY
SELECT chooses columns, WHERE filters rows and ORDER BY sorts the result.
- Never use SELECT * in production code
- LIMIT keeps results small

### Joins
INNER JOIN keeps matching rows; LEFT JOIN keeps every row from the left table.
- Join on keys
- Alias tables for readability

### GROUP BY and aggregates
COUNT, SUM and AVG collapse many rows into one per group.
- HAVING filters groups
- WHERE filters rows before grouping

## Building it for real

### Creating tables and constraints
CREATE TABLE defines columns, types and constraints such as NOT NULL and UNIQUE.
- Pick the smallest suitable type
- Add indexes for columns you search on

### Transactions
A transaction groups statements so that either all succeed or none do.
- ACID in one sentence
- Always roll back on error

### Project: library database
Design, create and populate a library database, then answer ten business questions with SQL.
- Draw the ER diagram first
- Write the queries before you finish the design


— StudyHall, Database Design with MySQL
