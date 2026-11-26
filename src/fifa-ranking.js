(function (root) {
  "use strict";

  // Official releases, newest first, with dates and source URLs.
  function validate(releases, teamIds) {
    if (!Array.isArray(releases) || !releases.length) return false;
    if (releases.some((release, index) => !/^\d{4}-\d{2}-\d{2}$/.test(release.date)
      || !Number.isFinite(Date.parse(release.date)) || !release.source
      || (index > 0 && releases[index - 1].date <= release.date)
      || teamIds.some((id) => !Number.isInteger(release.ranks?.[id]) || release.ranks[id] < 1))) return false;
    const histories = teamIds.map((id) => releases.map((release) => release.ranks[id]).join(":"));
    return new Set(histories).size === teamIds.length;
  }

  function compare(releases, leftId, rightId) {
    if (leftId === rightId) return 0;
    for (const release of releases) {
      const left = release.ranks[leftId];
      const right = release.ranks[rightId];
      if (!Number.isInteger(left) || !Number.isInteger(right) || left < 1 || right < 1) throw new Error("Missing FIFA ranking");
      if (left !== right) return left - right;
    }
    throw new Error("Earlier FIFA ranking release required");
  }

  root.G38FifaRanking = { validate, compare };
})(typeof globalThis !== "undefined" ? globalThis : this);
