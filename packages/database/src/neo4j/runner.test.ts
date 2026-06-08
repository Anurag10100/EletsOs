import { describe, expect, it } from 'vitest';
import { splitCypherStatements } from './runner.js';

describe('splitCypherStatements', () => {
  it('splits statements on semicolons and trims whitespace', () => {
    const content = 'CREATE CONSTRAINT a;\nCREATE INDEX b;\n';
    expect(splitCypherStatements(content)).toEqual(['CREATE CONSTRAINT a', 'CREATE INDEX b']);
  });

  it('strips line comments and blank statements', () => {
    const content = [
      '// header comment',
      'CREATE CONSTRAINT person_id IF NOT EXISTS',
      '  FOR (p:Person) REQUIRE p.id IS UNIQUE; // inline',
      '',
      '   ;',
      '// trailing comment only',
    ].join('\n');

    const statements = splitCypherStatements(content);
    expect(statements).toHaveLength(1);
    expect(statements[0]).toContain('CREATE CONSTRAINT person_id IF NOT EXISTS');
    expect(statements[0]).toContain('REQUIRE p.id IS UNIQUE');
    expect(statements[0]).not.toContain('//');
  });
});
