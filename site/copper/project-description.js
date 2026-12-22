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
  if (verified?.description) return verified.description;
  const scope = tidy(project.scope)
    .replace(/^eplan:\s*/i, '')
    .replace(/^(?:commercial )?expedited review\s*[-:]\s*/i, '')
    .replace(/^\[(?:public|pulblic) project\]\s*/i, '');
  if (scope && !/^(?:n\/?a|none|unknown|see plans|[-.]+)[.!]?$/i.test(scope)) return excerpt(scope);

  const facility = tidy(project.facility);
  const work = tidy(project.work);
  if (facility && facility.toLowerCase() !== tidy(project.name).toLowerCase() && !/^\d+ building permits?$/i.test(facility)) {
    return excerpt(work ? work + ' at ' + facility + '.' : 'Filing for ' + facility + '.');
  }
  const place = tidy(project.place) || tidy(project.city);
  return work && place ? excerpt(work + ' filing in ' + place + '. No scope description provided.') : 'No scope description provided in the filing.';
}
