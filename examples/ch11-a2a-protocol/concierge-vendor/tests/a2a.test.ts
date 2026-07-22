import { describe, test, expect } from 'vitest';
import type { Message, Part, AgentCard } from '../src/types.ts';

describe('A2A Protocol Schema and Types', () => {
  test('should validate message structure conforms to A2A spec', () => {
    const textPart: Part = { kind: 'text', text: 'Hello, Agent!' };
    const dataPart: Part = { kind: 'data', data: { key: 'value' } };

    const message: Message = {
      messageId: 'msg-123',
      role: 'user',
      parts: [textPart, dataPart]
    };

    expect(message.messageId).toBe('msg-123');
    expect(message.role).toBe('user');
    expect(message.parts.length).toBe(2);
    expect(message.parts[0]?.kind).toBe('text');
    expect(message.parts[1]?.kind).toBe('data');
  });

  test('should validate agent card structure', () => {
    const card: AgentCard = {
      name: 'Inventory Concierge',
      description: 'Finds inventory',
      // Matches the literal value vendor.ts's buildAgentCard() sets — see
      // src/vendor.ts and manuscript §11.8's Agent Card listing (both "1.0.0").
      protocolVersion: '1.0.0',
      url: 'http://localhost/a2a',
      capabilities: { streaming: true, pushNotifications: false },
      skills: [
        {
          id: 'inventory_check',
          name: 'Inventory Checker',
          description: 'Checks inventory count',
          tags: ['stock', 'warehouse'],
          inputModes: ['text'],
          outputModes: ['data']
        }
      ],
      additionalInterfaces: []
    };

    expect(card.name).toBe('Inventory Concierge');
    expect(card.skills[0]?.id).toBe('inventory_check');
  });
});
