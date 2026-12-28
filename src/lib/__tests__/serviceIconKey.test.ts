/// <reference types="jest" />
import { SERVICE_TEMPLATES } from '../../data/templates';
import { resolveIconKey } from '../serviceIconKey';

describe('resolveIconKey', () => {
  it('resolves every non-generic service template to its bundled icon key', () => {
    const missing = SERVICE_TEMPLATES.filter(
      (tpl) => tpl.id !== 'gym-membership' && resolveIconKey(tpl.id, tpl.name) === null
    ).map((tpl) => tpl.id);
    expect(missing).toEqual([]);
  });

  it('uses word-boundary and exact matching so short needles do not false-match', () => {
    expect(resolveIconKey(undefined, 'Max')).toBe('max');
    expect(resolveIconKey(undefined, 'HBO Max')).toBe('max');
    expect(resolveIconKey(undefined, 'iPhone Pro Max')).toBeNull();
    expect(resolveIconKey(undefined, 'OfficeMax')).toBeNull();
    expect(resolveIconKey(undefined, 'Calming Tea Club')).toBeNull();
    expect(resolveIconKey(undefined, 'Calm')).toBe('calm');
    expect(resolveIconKey(undefined, 'My Netflix Family')).toBe('netflix');
  });
});
