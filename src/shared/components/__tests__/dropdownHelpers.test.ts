import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDropdownPosition,
  filterDropdownOptions,
  findDuplicateDropdownNames,
  getDropdownInitials,
  shouldShowDropdownSearch,
  type DropdownOption,
} from '../Dropdown.tsx';

test('getDropdownInitials derives clean uppercase initials', () => {
  assert.equal(getDropdownInitials('Priya Nair'), 'PN');
  assert.equal(getDropdownInitials('Alex'), 'AL');
  assert.equal(getDropdownInitials('Mary Jane Watson'), 'MW');
  assert.equal(getDropdownInitials('   '), '?');
});

test('findDuplicateDropdownNames detects identical names case-insensitively', () => {
  const duplicates = findDuplicateDropdownNames([
    'Priya Nair',
    '  priya nair ',
    'Alex Chen',
    'Jordan Lee',
  ]);
  assert.equal(duplicates.has('priya nair'), true);
  assert.equal(duplicates.has('alex chen'), false);
  assert.equal(duplicates.has('jordan lee'), false);
});

test('shouldShowDropdownSearch enables search for explicit true or >8 options', () => {
  assert.equal(shouldShowDropdownSearch(true, 2), true);
  assert.equal(shouldShowDropdownSearch(false, 20), false);
  assert.equal(shouldShowDropdownSearch('auto', 8), false);
  assert.equal(shouldShowDropdownSearch('auto', 9), true);
});

test('filterDropdownOptions matches label, secondaryText, tertiaryText, and keywords', () => {
  const options: DropdownOption[] = [
    {
      value: 'u1',
      label: 'Priya Nair',
      secondaryText: 'Spark Me · 2 active',
      tertiaryText: 'priya.nair@liminalityglobal.com',
    },
    {
      value: 'u2',
      label: 'Priya Nair',
      secondaryText: 'Bug Me · 1 active',
      tertiaryText: 'priya.n@powersonic.net',
    },
    {
      value: 's1',
      label: '1. Initiation',
      secondaryText: '5d SLA · Spark Me',
      keywords: 'kickoff feasibility',
    },
  ];

  assert.equal(filterDropdownOptions(options, '').length, 3);
  assert.equal(filterDropdownOptions(options, 'powersonic.net').map((o) => o.value).join(','), 'u2');
  assert.equal(filterDropdownOptions(options, 'spark me').map((o) => o.value).join(','), 'u1,s1');
  assert.equal(filterDropdownOptions(options, 'kickoff').map((o) => o.value).join(','), 's1');
  assert.equal(filterDropdownOptions(options, 'nonexistent').length, 0);
});

test('computeDropdownPosition aligns panel with 6px gap, flips upwards when tight, and clamps to narrow viewports', () => {
  const downward = computeDropdownPosition(
    { top: 120, bottom: 162, left: 40, right: 340, width: 300, height: 42 },
    { width: 1280, height: 800 },
  );
  assert.equal(downward.placement, 'bottom');
  assert.equal(downward.top, 168);
  assert.equal(downward.left, 40);
  assert.equal(downward.width, 300);
  assert.equal(downward.maxHeight, 280);

  const upward = computeDropdownPosition(
    { top: 680, bottom: 722, left: 40, right: 340, width: 300, height: 42 },
    { width: 1280, height: 760 },
  );
  assert.equal(upward.placement, 'top');
  assert.equal(upward.bottom, 86); // 760 - 680 + 6
  assert.equal(upward.maxHeight, 280);

  const narrowMinWidth = computeDropdownPosition(
    { top: 100, bottom: 134, left: 290, right: 350, width: 60, height: 34 },
    { width: 360, height: 640 },
    { minPanelWidth: 148 },
  );
  assert.equal(narrowMinWidth.width, 148);
  assert.equal(narrowMinWidth.left, 204); // 360 - 148 - 8 viewport margin
});
