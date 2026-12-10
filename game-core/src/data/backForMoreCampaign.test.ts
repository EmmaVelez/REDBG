import { describe, it, expect } from 'vitest';
import {
  B4M_CAMPAIGNS,
  B4M_CAMPAIGN_IDS,
  B4M_CAMPAIGN_NAMES,
  B4M_CHAPTERS,
  b4mCampaignName,
  b4mCampaignOfScenario,
  b4mChapterOfScenario,
  b4mNextChapterScenario,
  b4mScenarioForChapter,
} from './backForMoreScenarios';

/**
 * Back For More campaign progression data: 4 campaigns x 3 Chapters, with the
 * Next Chapter chain the game-over overlay uses.
 */

describe('Back For More campaign progression', () => {
  it('groups all 12 Co-Op Chapters into four ordered campaigns', () => {
    expect(B4M_CHAPTERS).toBe(3);
    expect(B4M_CAMPAIGN_IDS).toEqual(['jake', 'chris', 'leon', 'ada']);
    expect(B4M_CAMPAIGNS).toHaveLength(4);
    const scenarios = B4M_CAMPAIGNS.flatMap(c => c.chapters.map(ch => ch.scenario));
    expect(new Set(scenarios).size).toBe(12);
    for (const campaign of B4M_CAMPAIGNS) {
      expect(campaign.name).toBe(B4M_CAMPAIGN_NAMES[campaign.id]);
      expect(campaign.chapters.map(ch => ch.chapter)).toEqual([1, 2, 3]);
      expect(campaign.chapters.map(ch => ch.scenario)).toEqual([
        `b4m${campaign.id.charAt(0).toUpperCase()}${campaign.id.slice(1)}1`,
        `b4m${campaign.id.charAt(0).toUpperCase()}${campaign.id.slice(1)}2`,
        `b4m${campaign.id.charAt(0).toUpperCase()}${campaign.id.slice(1)}3`,
      ]);
    }
  });

  it('resolves the campaign and Chapter of a scenario', () => {
    expect(b4mCampaignOfScenario('b4mJake1')).toBe('jake');
    expect(b4mChapterOfScenario('b4mJake1')).toBe(1);
    expect(b4mCampaignOfScenario('b4mAda3')).toBe('ada');
    expect(b4mChapterOfScenario('b4mAda3')).toBe(3);
    // Classics, Mercenaries and non-B4M scenarios have no campaign.
    expect(b4mCampaignOfScenario('b4mLeonClassic1')).toBeUndefined();
    expect(b4mCampaignOfScenario('b4mJake1Merc')).toBeUndefined();
    expect(b4mCampaignOfScenario('firstTimer')).toBeUndefined();
    expect(b4mChapterOfScenario('firstTimer')).toBeUndefined();
  });

  it('round-trips a campaign Chapter to its scenario id', () => {
    for (const campaign of B4M_CAMPAIGNS) {
      for (const chapter of campaign.chapters) {
        expect(b4mScenarioForChapter(campaign.id, chapter.chapter)).toBe(chapter.scenario);
      }
    }
    expect(b4mScenarioForChapter('jake', 4)).toBeUndefined();
    expect(b4mScenarioForChapter('unknown', 1)).toBeUndefined();
  });

  it('chains Next Chapter up to Chapter 3 and stops', () => {
    expect(b4mNextChapterScenario('b4mJake1')).toBe('b4mJake2');
    expect(b4mNextChapterScenario('b4mJake2')).toBe('b4mJake3');
    expect(b4mNextChapterScenario('b4mJake3')).toBeUndefined();
    expect(b4mNextChapterScenario('b4mChris1')).toBe('b4mChris2');
    expect(b4mNextChapterScenario('b4mLeon2')).toBe('b4mLeon3');
    expect(b4mNextChapterScenario('b4mAda1')).toBe('b4mAda2');
    // Off-campaign scenarios never advance.
    expect(b4mNextChapterScenario('firstTimer')).toBeUndefined();
    expect(b4mNextChapterScenario('b4mJake1Merc')).toBeUndefined();
  });

  it('provides friendly campaign names', () => {
    expect(b4mCampaignName('jake')).toBe("Jake's Story");
    expect(b4mCampaignName('ada')).toBe("Ada's Story");
    expect(b4mCampaignName('mystery')).toBe('mystery');
  });
});