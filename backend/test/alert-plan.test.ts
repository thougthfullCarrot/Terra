import { describe, expect, it } from 'vitest';
import { alertPlan } from '../../site/access.js';

describe('Jobs page: email me roles like these', () => {
  it('turns alerts on for just the shown city when they were off', () => {
    const plan = alertPlan({ email_alerts: false, alert_cities: ['Dallas'], alert_kinds: [] }, { city: 'Houston' });
    expect(plan).toMatchObject({ offer: true, covered: false, city: 'Houston' });
    expect(plan.next).toMatchObject({ emailAlerts: true, alertCities: ['Houston'], alertKinds: [] });
  });

  it('widens alerts that are on, and sees when they already cover the filters', () => {
    const on = { email_alerts: true, alert_cities: ['Dallas'], alert_kinds: ['Internship'], alert_min_match: 75 };
    const plan = alertPlan(on, { city: 'Houston', kind: 'Internship' });
    expect(plan.covered).toBe(false);
    expect(plan.next).toMatchObject({ alertCities: ['Dallas', 'Houston'], alertKinds: ['Internship'], goodMatchesOnly: true });
    expect(alertPlan(on, { city: 'Dallas', kind: 'Internship' }).covered).toBe(true);
    expect(alertPlan({ email_alerts: true, alert_cities: [], alert_kinds: [] }, { city: 'Austin' }).covered).toBe(true);
  });

  it('offers nothing for filters the alerts cannot follow', () => {
    expect(alertPlan(null, { city: 'Waco' }).offer).toBe(false);
    expect(alertPlan(null, { kind: 'Contract' }).offer).toBe(false);
    // Full-time and part-time are every role the alerts send, so the offer stands without them.
    expect(alertPlan(null, { city: 'Austin', kind: 'Full-time' })).toMatchObject({ offer: true, kind: '' });
  });
});
