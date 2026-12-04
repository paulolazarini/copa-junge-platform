/** Pure CJ7 result aggregation; no Pick'em or fantasy state is read or changed. */
(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CJ7Standings = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const PLAYOFF_IDS = new Set(['semifinal1', 'semifinal2', 'final', 'r6-1', 'r6-2', 'r7-1']);

  function fixtureKey(fixture) { return String(fixture?.id || fixture?.matchId || ''); }

  function isPlayoffFixture(fixture, result) {
    const id = fixtureKey(fixture || result);
    return PLAYOFF_IDS.has(id)
      || fixture?.stage === 'playoff'
      || fixture?.format === 'MD3'
      || result?.stage === 'playoff'
      || result?.format === 'MD3'
      || Number(fixture?.round ?? result?.round) >= 6;
  }

  function matchesForRound(fixtures, round) {
    return (fixtures || []).filter(fixture => fixture.round === round);
  }

  function completedResult(fixture, results) {
    if (!fixture || !Array.isArray(results)) return null;
    const id = fixtureKey(fixture);
    const result = results.find(item => item?.id === id);
    if (!result || result.status !== 'completed' || result.teamA !== (fixture.home || fixture.teamA)
      || result.teamB !== (fixture.away || fixture.teamB) || !Array.isArray(result.maps)) return null;
    const isPlayoff = isPlayoffFixture(fixture, result);
    if (isPlayoff ? (result.maps.length < 2 || result.maps.length > 3) : result.maps.length !== 2) return null;
    const mapIds = new Set();
    let winsA = 0;
    let winsB = 0;
    for (const map of result.maps) {
      if (!map || !map.map || mapIds.has(map.map)
        || !Number.isInteger(map.teamAScore) || map.teamAScore < 0
        || !Number.isInteger(map.teamBScore) || map.teamBScore < 0
        || map.teamAScore === map.teamBScore) return null;
      mapIds.add(map.map);
      if (map.teamAScore > map.teamBScore) winsA++;
      else winsB++;
    }
    if (isPlayoff && (Math.max(winsA, winsB) !== 2 || winsA === winsB || (result.maps.length === 3 && winsA + winsB !== 3))) return null;
    return result;
  }

  function roundProgress(fixtures, results, round, officiallyClosedRounds = []) {
    const roundFixtures = matchesForRound(fixtures, round);
    const completed = roundFixtures.filter(fixture => completedResult(fixture, results));
    const closed = officiallyClosedRounds.includes(round) && completed.length === roundFixtures.length && roundFixtures.length > 0;
    let state = 'scheduled';
    if (closed) state = 'closed';
    else if (completed.length === roundFixtures.length && roundFixtures.length > 0) state = 'pending-official-closure';
    else if (completed.length > 0) state = 'partial';
    return Object.freeze({ round, completed: completed.length, total: roundFixtures.length, state });
  }

  function nonNegativeInt(value) {
    return Number.isInteger(value) && value >= 0 ? value : null;
  }

  function positiveOrder(value) {
    return Number.isInteger(value) && value > 0 ? value : null;
  }

  function buildStandings(teams, fixtures, results, tiebreakers = {}) {
    const knifeOverrides = tiebreakers?.knifeZeus || tiebreakers?.facadasZews || {};
    const drawOverrides = tiebreakers?.drawOrder || tiebreakers?.sorteio || {};

    const rowsById = new Map((teams || []).map(team => {
      const baseKnife = nonNegativeInt(knifeOverrides[team.id] ?? team.knifeZeus ?? team.facadasZews);
      const drawOrder = positiveOrder(drawOverrides[team.id] ?? team.drawOrder ?? team.sorteio);
      return [team.id, {
        ...team,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        points: 0,
        roundsFor: 0,
        roundsAgainst: 0,
        roundDiff: 0,
        knifeZeus: baseKnife ?? 0,
        hasKnifeZeusData: baseKnife !== null,
        drawOrder,
        form: [],
        tieStatus: 'none',
        positionStart: 0,
        positionEnd: 0,
        positionLabel: '—',
      }];
    }));
    const completeFixtures = [];
    const headToHead = new Map();

    for (const fixture of fixtures || []) {
      if (isPlayoffFixture(fixture)) continue;
      const result = completedResult(fixture, results);
      if (!result) continue;
      const rowA = rowsById.get(result.teamA);
      const rowB = rowsById.get(result.teamB);
      if (!rowA || !rowB) continue;

      let mapWinsA = 0;
      let mapWinsB = 0;
      rowA.played++;
      rowB.played++;
      const matchKnifeA = nonNegativeInt(result.teamAKnifeZeus ?? result.teamAFacadasZews);
      const matchKnifeB = nonNegativeInt(result.teamBKnifeZeus ?? result.teamBFacadasZews);
      if (matchKnifeA !== null) {
        rowA.knifeZeus += matchKnifeA;
        rowA.hasKnifeZeusData = true;
      }
      if (matchKnifeB !== null) {
        rowB.knifeZeus += matchKnifeB;
        rowB.hasKnifeZeusData = true;
      }
      for (const map of result.maps) {
        rowA.roundsFor += map.teamAScore;
        rowA.roundsAgainst += map.teamBScore;
        rowA.roundDiff += map.teamAScore - map.teamBScore;
        rowB.roundsFor += map.teamBScore;
        rowB.roundsAgainst += map.teamAScore;
        rowB.roundDiff += map.teamBScore - map.teamAScore;
        const mapKnifeA = nonNegativeInt(map.teamAKnifeZeus ?? map.teamAFacadasZews);
        const mapKnifeB = nonNegativeInt(map.teamBKnifeZeus ?? map.teamBFacadasZews);
        if (mapKnifeA !== null) {
          rowA.knifeZeus += mapKnifeA;
          rowA.hasKnifeZeusData = true;
        }
        if (mapKnifeB !== null) {
          rowB.knifeZeus += mapKnifeB;
          rowB.hasKnifeZeusData = true;
        }
        if (map.teamAScore > map.teamBScore) {
          mapWinsA++;
          rowA.points++;
        } else {
          mapWinsB++;
          rowB.points++;
        }
      }

      if (mapWinsA > mapWinsB) {
        rowA.wins++;
        rowB.losses++;
        rowA.form.push({ round: fixture.round, result: 'V' });
        rowB.form.push({ round: fixture.round, result: 'D' });
      } else if (mapWinsB > mapWinsA) {
        rowB.wins++;
        rowA.losses++;
        rowB.form.push({ round: fixture.round, result: 'V' });
        rowA.form.push({ round: fixture.round, result: 'D' });
      } else {
        rowA.draws++;
        rowB.draws++;
        rowA.form.push({ round: fixture.round, result: 'E' });
        rowB.form.push({ round: fixture.round, result: 'E' });
      }

      const pair = [result.teamA, result.teamB].sort().join('|');
      const h2h = headToHead.get(pair) || { teamA: result.teamA, teamB: result.teamB, pointsA: 0, pointsB: 0 };
      if (h2h.teamA === result.teamA) {
        h2h.pointsA += mapWinsA;
        h2h.pointsB += mapWinsB;
      } else {
        h2h.pointsA += mapWinsB;
        h2h.pointsB += mapWinsA;
      }
      headToHead.set(pair, h2h);
      completeFixtures.push({ fixture, result, teamA: result.teamA, teamB: result.teamB, mapWinsA, mapWinsB });
    }

    const rows = [...rowsById.values()];
    const pointBuckets = new Map();
    for (const row of rows) {
      row.facadasZews = row.knifeZeus;
      const bucket = pointBuckets.get(row.points) || [];
      bucket.push(row);
      pointBuckets.set(row.points, bucket);
    }

    function compareSecondaryTiebreakers(a, b) {
      if (b.roundDiff !== a.roundDiff) return b.roundDiff - a.roundDiff;
      if (b.knifeZeus !== a.knifeZeus) return b.knifeZeus - a.knifeZeus;
      if (a.drawOrder != null && b.drawOrder != null && a.drawOrder !== b.drawOrder) return a.drawOrder - b.drawOrder;
      return 0;
    }

    for (const bucket of pointBuckets.values()) {
      const winBuckets = new Map();
      for (const row of bucket) {
        const wb = winBuckets.get(row.wins) || [];
        wb.push(row);
        winBuckets.set(row.wins, wb);
      }
      for (const winSubBucket of winBuckets.values()) {
        const allDirectMatchesPlayed = winSubBucket.length > 1 && winSubBucket.every((team, index) => winSubBucket.slice(index + 1).every(other => {
          const pair = [team.id, other.id].sort().join('|');
          return headToHead.has(pair);
        }));
        if (allDirectMatchesPlayed) {
          const subBucketIds = new Set(winSubBucket.map(row => row.id));
          for (const row of winSubBucket) {
            row.headToHeadPoints = 0;
            for (const entry of headToHead.values()) {
              if (entry.teamA === row.id && subBucketIds.has(entry.teamB)) row.headToHeadPoints += entry.pointsA;
              else if (entry.teamB === row.id && subBucketIds.has(entry.teamA)) row.headToHeadPoints += entry.pointsB;
            }
          }
          winSubBucket.sort((a, b) => b.headToHeadPoints - a.headToHeadPoints || compareSecondaryTiebreakers(a, b));
        } else {
          for (const row of winSubBucket) row.headToHeadPoints = null;
          winSubBucket.sort(compareSecondaryTiebreakers);
        }
      }
    }

    rows.sort((a, b) => b.points - a.points
      || b.wins - a.wins
      || (a.headToHeadPoints != null && b.headToHeadPoints != null ? b.headToHeadPoints - a.headToHeadPoints : 0)
      || compareSecondaryTiebreakers(a, b)
      || (teams || []).findIndex(team => team.id === a.id) - (teams || []).findIndex(team => team.id === b.id));

    let position = 1;
    for (let index = 0; index < rows.length;) {
      let end = index;
      while (end + 1 < rows.length && rows[end + 1].points === rows[index].points
        && rows[end + 1].wins === rows[index].wins
        && rows[end + 1].headToHeadPoints === rows[index].headToHeadPoints
        && rows[end + 1].roundDiff === rows[index].roundDiff
        && rows[end + 1].knifeZeus === rows[index].knifeZeus
        && rows[end + 1].drawOrder === rows[index].drawOrder) end++;
      const positionEnd = position + end - index;
      const label = positionEnd === position ? `${position}º` : `${position}º–${positionEnd}º`;
      for (let cursor = index; cursor <= end; cursor++) {
        rows[cursor].positionStart = position;
        rows[cursor].positionEnd = positionEnd;
        rows[cursor].positionLabel = label;
        rows[cursor].tieStatus = positionEnd > position ? 'pending' : 'resolved';
        rows[cursor].form.sort((a, b) => a.round - b.round);
        rows[cursor].form = rows[cursor].form.map(item => item.result);
      }
      position = positionEnd + 1;
      index = end + 1;
    }

    return Object.freeze({
      rows: Object.freeze(rows.map(row => Object.freeze(row))),
      completedMatchCount: completeFixtures.length,
      pendingMatchCount: Math.max(0, (fixtures || []).filter(fixture => !isPlayoffFixture(fixture)).length - completeFixtures.length),
    });
  }

  return Object.freeze({ buildStandings, roundProgress, completedResult, isPlayoffFixture });
}));
