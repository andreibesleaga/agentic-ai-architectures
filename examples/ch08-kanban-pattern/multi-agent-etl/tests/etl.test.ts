import { describe, test, expect } from 'vitest';
import { Agent, Task } from 'kaibanjs';

describe('Kanban ETL Pipeline Components', () => {
  test('should correctly initialize agents and tasks with TODO status', () => {
    const agent = new Agent({
      name: 'Test Agent',
      role: 'Tester',
      goal: 'Verify component initialization',
      background: 'Testing suite'
    });

    const task = new Task({
      title: 'Test Task',
      description: 'Verify state and config',
      expectedOutput: 'Clean test run',
      agent
    });

    expect(agent.name).toBe('Test Agent');
    expect(task.title).toBe('Test Task');
    expect(task.status).toBe('TODO');
  });
});
