const tidy = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';

function excerpt(scope, limit = 160) {
  if (scope.length <= limit) return scope;
  // Prefer complete sentences when the first sentence fits. Keep a word
  // boundary for long permit descriptions, which are often one sentence.
  const stop = scope.slice(0, limit + 1).lastIndexOf('. ');
  if (stop > 45 && /[a-z]{3}\.$/i.test(scope.slice(0, stop + 1))) return scope.slice(0, stop + 1);
  const split = scope.lastIndexOf(' ', limit - 1);
  return scope.slice(0, split > 40 ? split : limit - 1).replace(/[,:;–-]+$/, '') + '…';
}

export function projectDescription(project, verified) {
  if (verified?.description) return {text:verified.description, basis:'verified'};
  const scope = tidy(project.scope)
    .replace(/^eplan:\s*/i, '')
    .replace(/^(?:commercial )?expedited review\s*[-:]\s*/i, '')
    .replace(/^\[(?:public|pulblic) project\]\s*/i, '');
  if (scope && !/^(?:n\/?a|none|unknown|see plans|[-.]+)[.!]?$/i.test(scope)) {
    return {text:excerpt(scope), basis:'scope'};
  }

  const facility = tidy(project.facility);
  const work = tidy(project.work);
  const place = tidy(project.place) || tidy(project.city);
  const namedFacility = facility && facility.toLowerCase() !== tidy(project.name).toLowerCase() && !/^\d+ building permits?$/i.test(facility);
  let text = (work || 'Development') + ' filing';
  if (namedFacility) text += ' for ' + facility;
  if (place) text += ' in ' + place;
  text += '.';
  if (Number.isFinite(project.squareFeet) && project.squareFeet > 0) {
    text += ' The filing lists ' + Math.round(project.squareFeet).toLocaleString('en-US') + ' sq ft.';
  } else if (!namedFacility) {
    text += project.awaiting ? ' Scope details are pending.' : ' No scope description provided.';
  }
  return {text:excerpt(text), basis:'filing'};
}
