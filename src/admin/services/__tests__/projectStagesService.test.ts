import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGES } from '../../data/seedData.ts';
import { normalizeProjectStagesResponse } from '../projectStagesService.ts';

test('normalizes and sorts GET /api/auth/project-stages response by stage_order', () => {
  const apiPayload = {
    projectstages: [
      {
        id: 2,
        stage_code: 'PLANNING',
        stage_name: 'Planning',
        description: 'Set requirements, timeline, budget, resources, risks, and milestones.',
        stage_order: 1,
        sla_days: 6,
        gate_type: 'CAPTAIN',
        project_count: 1,
      },
      {
        id: 1,
        stage_code: 'INITIATION',
        stage_name: 'Initiation',
        description: "Define the idea, goals, scope, stakeholders, and whether it's feasible.",
        stage_order: 2,
        sla_days: 7,
        gate_type: 'CAPTAIN',
        project_count: 1,
      },
      {
        id: 4,
        stage_code: 'EXECUTION',
        stage_name: 'Execution/Development',
        description: 'Build the actual deliverables, following the plan.',
        stage_order: 4,
        sla_days: 4,
        gate_type: 'CAPTAIN',
        project_count: 1,
      },
      {
        id: 3,
        stage_code: 'DESIGN',
        stage_name: 'Design',
        description: 'Work out the architecture, UI/UX, and technical or process design.',
        stage_order: 3,
        sla_days: 5,
        gate_type: 'CAPTAIN',
        project_count: 2,
      },
      {
        id: 6,
        stage_code: 'DEPLOYMENT',
        stage_name: 'Deployment/Launch',
        description: 'Release to production or hand over to users, with training and documentation.',
        stage_order: 6,
        sla_days: 2,
        gate_type: 'ADMIN',
        project_count: 2,
      },
    ],
  };

  const result = normalizeProjectStagesResponse(apiPayload, STAGES);

  assert.equal(result.length, 5);
  assert.deepEqual(
    result.map((s) => `${s.stageOrder}. ${s.stageName}`),
    [
      '1. Planning',
      '2. Initiation',
      '3. Design',
      '4. Execution/Development',
      '6. Deployment/Launch',
    ],
  );

  assert.equal(result[0].slaDays, 6);
  assert.equal(result[0].gateDisplay, 'Captain');
  assert.equal(result[0].projectCount, 1);
  assert.equal(result[0].filterStageId, 'Planning');
  assert.equal(result[0].defaultOwner, 'Spark Me');

  assert.equal(result[3].filterStageId, 'Development');
  assert.equal(result[3].defaultOwner, 'Ping Me');

  assert.equal(result[4].gate, 'Admin');
  assert.equal(result[4].gateDisplay, 'Admin');
  assert.equal(result[4].projectCount, 2);
  assert.equal(result[4].filterStageId, 'Deployment');
});

test('supports code field and preserves exact stage code for custom stages', () => {
  const result = normalizeProjectStagesResponse({
    projectstages: [
      {
        id: 99,
        code: 'Legal_Review',
        stage_name: 'Legal Review',
        description: 'Compliance and legal checks',
        stage_order: 9,
        sla_days: 5,
        gate_type: 'ADMIN',
        project_count: 3,
      },
      {
        id: 100,
        stage_code: 'SECURITY_AUDIT',
        stage_name: 'Security Audit',
        description: 'Penetration testing and threat model review',
        stage_order: 10,
        sla_days: 4,
        gate_type: 'CAPTAIN',
        project_count: 0,
      },
    ],
  });

  assert.equal(result.length, 2);
  assert.equal(result[0].stageCode, 'Legal_Review');
  assert.equal(result[0].filterStageId, 'Legal Review');
  assert.equal(result[0].projectCount, 3);
  assert.equal(result[1].stageCode, 'SECURITY_AUDIT');
  assert.equal(result[1].filterStageId, 'Security Audit');
  assert.equal(result[1].projectCount, 0);
});
