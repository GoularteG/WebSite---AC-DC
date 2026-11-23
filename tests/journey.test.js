import test from 'node:test';
import assert from 'node:assert/strict';
import { chapters, chapterAt, clamp, distanceAtProgress, roadX, JOURNEY_LENGTH, billboardDistance, upcomingBillboardAt, scrollTopForProgress, shouldCommitProgress } from '../src/data/journey.js';
import { entries } from '../src/data/book.js';
import { licensedPhotoSources } from '../src/data/historyPhotos.js';
test('chapter boundaries and end are reachable in both directions', () => {
  assert.equal(chapters.length, 9);
  assert.equal(chapters.filter(chapter => chapter.narrative).length, 8);
  assert.equal(chapters.at(-1).id, 'hell-gate');
  for (const chapter of [...chapters, ...chapters.toReversed()]) assert.equal(chapterAt(chapter.progress).id, chapter.id);
  assert.equal(clamp(-1),0); assert.equal(clamp(2),1);
});
test('first three chapters use distinct archival band photos and identify retrospective images', () => {
  const firstPhotos = chapters.slice(0, 3).map(chapter => chapter.image);
  assert.equal(new Set(firstPhotos.map(image => image.sourceUrl)).size, 3);
  assert.ok(firstPhotos.every(image => image.description.includes('AC/DC') || image.description.includes('Angus')));
  assert.ok(firstPhotos.slice(0, 2).every(image => image.kind === 'retrospective-band-photograph' && image.caption.includes('retrospectiva')));
  assert.equal(firstPhotos[2].captured, '1977');
});
test('every billboard prefers a direct CORS-friendly upload.wikimedia.org URL first', () => {
  for (const chapter of chapters.slice(0, 8)) {
    const sources = licensedPhotoSources(chapter.image);
    assert.ok(sources[0]?.startsWith('https://upload.wikimedia.org/wikipedia/commons/'));
    assert.ok(sources.some(url => url.startsWith('https://commons.wikimedia.org/wiki/Special:Redirect/file/')));
  }
});
test('billboard chapters remain spaced before the final gate and road motion is reversible', () => {
  assert.equal(distanceAtProgress(0), 0);
  assert.equal(distanceAtProgress(1), JOURNEY_LENGTH);
  let previous = 0;
  for (let step = 0; step <= 1000; step++) {
    const distance = distanceAtProgress(step / 1000);
    assert.ok(distance >= previous && distance - previous < 2);
    previous = distance;
  }
  const markers = chapters.slice(0, 8).map(chapter => distanceAtProgress(chapter.progress));
  assert.ok(markers.every((distance, index) => index === 0 || distance - markers[index - 1] > 40));
  assert.ok(markers.at(-1) + 26 < distanceAtProgress(chapters.at(-1).progress));
});
test('roadside prompt advances at each billboard, including on mobile and reverse travel', () => {
  for (const mobile of [false, true]) {
    for (let index = 0; index < 7; index++) {
      const distance = billboardDistance(chapters[index], mobile);
      const before = (distance - .01) / JOURNEY_LENGTH;
      const after = (distance + .01) / JOURNEY_LENGTH;
      // Distance easing means progress needs to be found by inversion.
      const toProgress = target => {
        let low = 0, high = 1;
        for (let step = 0; step < 30; step++) {
          const mid = (low + high) / 2;
          if (distanceAtProgress(mid) < target) low = mid;
          else high = mid;
        }
        return (low + high) / 2;
      };
      assert.equal(upcomingBillboardAt(toProgress(distance - .01), mobile)?.id, chapters[index].id);
      assert.equal(upcomingBillboardAt(toProgress(distance + .01), mobile)?.id, chapters[index + 1].id);
      assert.ok(after > before);
    }
  }
});
test('road is continuous with gentle bends across the full playable route', () => {
  for(let s=0;s<JOURNEY_LENGTH;s+=.5) { assert.ok(Number.isFinite(roadX(s))); assert.ok(Math.abs(roadX(s+.5)-roadX(s))<.12); }
});
test('each book entry is a separate extensible page', () => {
  assert.equal(entries.length, 8);
  assert.equal(new Set(entries.map(entry=>entry.id)).size,entries.length);
  assert.ok(entries.every(entry=>entry.title && entry.label && entry.paragraphs.length));
});
test('chapter jumps round scroll targets so every marker lands inside its chapter', () => {
  for (const max of [3917, 4250, 6123, 7812, 9500]) {
    for (let index = 0; index < chapters.length; index++) {
      const chapter = chapters[index];
      const target = chapter.id === 'hell-gate' ? 1 : chapter.progress;
      const top = scrollTopForProgress(target, max);
      const landed = top / max;
      assert.equal(chapterAt(landed).id, chapter.id);
      if (index < 8) {
        assert.equal(upcomingBillboardAt(landed, false)?.id, chapter.id);
        assert.equal(upcomingBillboardAt(landed, true)?.id, chapter.id);
      }
    }
  }
});
test('progress commits immediately across chapter and billboard boundaries during smooth ease-out', () => {
  assert.equal(shouldCommitProgress(0.3065, 0.31, false), true);
  assert.equal(shouldCommitProgress(0.31, 0.3065, false), true);
  assert.equal(shouldCommitProgress(0.25, 0.252, false), true);
  assert.equal(shouldCommitProgress(0.27, 0.272, false), false);
  assert.equal(shouldCommitProgress(0.27, 0.2745, false), true);
});
