import { i18nStore } from '../i18n/translations';

export type CampaignAct = 1 | 2 | 3 | 4;

export type MissionObjectiveId =
  | 'infiltrate'
  | 'sate'
  | 'rendang'
  | 'nametag'
  | 'kresek'
  | 'zuppa'
  | 'distraction'
  | 'escape';

export interface MissionObjectiveState {
  id: MissionObjectiveId;
  icon: string;
  label: string;
  completed: boolean;
  locked: boolean;
}

export type BonusSideQuestId =
  | 'sogok_parkir'
  | 'selfie_pelaminan'
  | 'tupperware_pro'
  | 'souvenir_vip';

export interface BonusSideQuestState {
  id: BonusSideQuestId;
  title: string;
  desc: string;
  completed: boolean;
}

export interface MissionSnapshot {
  act: CampaignAct;
  actBadge: string;
  actTitle: string;
  objectives: MissionObjectiveState[];
  sideQuests: BonusSideQuestState[];
  sideQuestsCompletedCount: number;
  sideHedgeShortcutUnlocked: boolean;
  allCoreComplete: boolean;
  canEscapeNow: boolean;
  lockdownActive: boolean;
  plotTwistDiscovered: boolean;
  hasAmplopKosong: boolean;
  carryingZuppa: boolean;
  woHighAlert: boolean;
  hasNameTagPanitia: boolean;
  plateEatRemaining: number;
  sirupShieldRemaining: number;
}

/**
 * Phase 6B 4-Act Progressive Story Campaign & Act Checkpoint Manager:
 * - Act 1: "Misi Masuk Tenda" (Infiltrate via Guestbook Mini-Choice OR Side Garden Gap)
 * - Act 2: "Pemetaan & Perut Kosong" (Sample Sate & Rendang, steal Name Tag Panitia & Pack Tupperware Emak)
 * - Act 3: "Plot Twist & Misi Zuppa VIP" (Rina & Sultan Kevin ex-girlfriend twist + Dika + Scoop Golden Zuppa)
 * - Act 4: "LOCKDOWN KATERING! KABUR!" (Trigger Fuse Box Blackout OR Organ Tunggal Remix -> Escape!)
 */
export class MissionSystem {
  public static readonly PLATE_EAT_DURATION = 8.0;
  public static readonly SIRUP_SHIELD_DURATION = 12.0;

  private act: CampaignAct = 1;
  private completedInfiltrate = false;
  private completedSate = false;
  private completedRendang = false;
  private hasNameTagPanitia = false;
  private completedKresek = false;
  private plotTwistDiscovered = false;
  private completedZuppa = false;
  private lockdownActive = false;
  private completedDistraction = false;
  private completedEscape = false;

  private hasAmplopKosong = true;
  private carryingZuppa = false;
  private woHighAlert = false;

  private plateEatRemaining = 0;
  private sirupShieldRemaining = 0;

  // Optional Side Quests (Bonus 1-4)
  private sideSogokParkir = false;
  private sideSelfiePelaminan = false;
  private sideTupperwarePro = false;
  private sideSouvenirVip = false;
  private cleanBuffetStations = new Set<'sate' | 'rendang'>();

  public reset(): void {
    this.act = 1;
    this.completedInfiltrate = false;
    this.completedSate = false;
    this.completedRendang = false;
    this.hasNameTagPanitia = false;
    this.completedKresek = false;
    this.plotTwistDiscovered = false;
    this.completedZuppa = false;
    this.lockdownActive = false;
    this.completedDistraction = false;
    this.completedEscape = false;

    this.hasAmplopKosong = true;
    this.carryingZuppa = false;
    this.woHighAlert = false;

    this.plateEatRemaining = 0;
    this.sirupShieldRemaining = 0;

    this.sideSogokParkir = false;
    this.sideSelfiePelaminan = false;
    this.sideTupperwarePro = false;
    this.sideSouvenirVip = false;
    this.cleanBuffetStations.clear();
  }

  /**
   * Restores campaign progress cleanly to the start of a given Act Checkpoint!
   */
  public restoreActCheckpoint(targetAct: CampaignAct): void {
    this.reset();
    this.act = targetAct;

    if (targetAct >= 2) {
      this.completedInfiltrate = true;
      this.hasAmplopKosong = false;
    }
    if (targetAct >= 3) {
      this.completedSate = true;
      this.completedRendang = true;
      this.hasNameTagPanitia = true;
      this.completedKresek = true;
      this.plotTwistDiscovered = true;
    }
    if (targetAct >= 4) {
      this.completedZuppa = true;
      this.carryingZuppa = true;
      this.woHighAlert = true;
      this.lockdownActive = true;
      this.completedDistraction = false;
    }
  }

  public getCurrentAct(): CampaignAct {
    return this.act;
  }

  public isPlotTwistDiscovered(): boolean {
    return this.plotTwistDiscovered;
  }

  public isLockdownActive(): boolean {
    return this.lockdownActive;
  }

  public hasCompletedDistraction(): boolean {
    return this.completedDistraction;
  }

  /**
   * Marks Act 1 Infiltration complete (via Guestbook bluff or sneaking inside).
   * Returns true if this transitioned from Act 1 -> Act 2.
   */
  public markInfiltrated(): boolean {
    if (this.completedInfiltrate) return false;
    this.completedInfiltrate = true;
    if (this.act === 1) {
      this.act = 2;
      this.checkAct2To3Advance();
      return true;
    }
    return false;
  }

  /**
   * Triggers the Ex-Girlfriend ("Rina & Sultan Kevin") Plot Twist reveal.
   * Returns true on the first discovery so the scene can fire the dramatic reveal & spawn Dika!
   */
  public discoverPlotTwist(): boolean {
    if (this.plotTwistDiscovered) return false;
    this.plotTwistDiscovered = true;
    return true;
  }

  public collectSatePlate(): boolean {
    this.completedSate = true;
    this.plateEatRemaining = MissionSystem.PLATE_EAT_DURATION;
    return this.checkAct2To3Advance();
  }

  public collectRendangPlate(): boolean {
    this.completedRendang = true;
    this.plateEatRemaining = MissionSystem.PLATE_EAT_DURATION;
    return this.checkAct2To3Advance();
  }

  public refillBuffetPlate(): void {
    this.plateEatRemaining = MissionSystem.PLATE_EAT_DURATION;
  }

  public collectSirupGlass(): void {
    this.sirupShieldRemaining = MissionSystem.SIRUP_SHIELD_DURATION;
  }

  public equipNameTagPanitia(): boolean {
    this.hasNameTagPanitia = true;
    return this.checkAct2To3Advance();
  }

  public collectKresekLoot(): boolean {
    this.completedKresek = true;
    return this.checkAct2To3Advance();
  }

  /**
   * Scooping Golden Zuppa Soup completes Act 3 and triggers Act 4 LOCKDOWN!
   * Returns true if Act 4 Lockdown just began.
   */
  public collectZuppaVip(): boolean {
    this.completedZuppa = true;
    this.carryingZuppa = true;
    this.woHighAlert = true;
    const enteringAct4 = this.act < 4;
    this.act = 4;
    this.lockdownActive = !this.completedDistraction;
    return enteringAct4;
  }

  /**
   * Called when Budi sabotages the Kitchen Fuse Box OR blasts Organ Tunggal Koplo Remix during Act 4.
   * Lifts the Lockdown Front Gate seal & unlocks both Escape routes!
   */
  public completeBigDistraction(): boolean {
    if (this.act < 4 || this.completedDistraction) return false;
    this.completedDistraction = true;
    this.lockdownActive = false;
    return true;
  }

  public consumeAmplopKosong(): boolean {
    if (!this.hasAmplopKosong) return false;
    this.hasAmplopKosong = false;
    return true;
  }

  public markEscaped(): void {
    if (this.canEscapeNow()) {
      this.completedEscape = true;
    }
  }

  public areAct2ObjectivesComplete(): boolean {
    return (
      this.completedSate &&
      this.completedRendang &&
      this.hasNameTagPanitia &&
      this.completedKresek
    );
  }

  public areCoreObjectivesComplete(): boolean {
    return this.completedZuppa && this.completedDistraction;
  }

  public canEscapeNow(): boolean {
    if (this.act === 4 && this.completedZuppa && this.sideSogokParkir) {
      return true; // Secret Side-Hedge Escape Shortcut unlocked by Sogok Kang Parkir!
    }
    return this.act === 4 && this.completedZuppa && this.completedDistraction && !this.lockdownActive;
  }

  public isSideHedgeShortcutUnlocked(): boolean {
    return this.sideSogokParkir;
  }

  public completeSideQuest(id: BonusSideQuestId): boolean {
    if (id === 'sogok_parkir') {
      if (this.sideSogokParkir) return false;
      this.sideSogokParkir = true;
      return true;
    }
    if (id === 'selfie_pelaminan') {
      if (this.sideSelfiePelaminan) return false;
      this.sideSelfiePelaminan = true;
      return true;
    }
    if (id === 'tupperware_pro') {
      if (this.sideTupperwarePro) return false;
      this.sideTupperwarePro = true;
      return true;
    }
    if (id === 'souvenir_vip') {
      if (this.sideSouvenirVip) return false;
      this.sideSouvenirVip = true;
      return true;
    }
    return false;
  }

  public recordCleanBuffetStation(station: 'sate' | 'rendang', alerted: boolean): boolean {
    if (alerted || this.sideTupperwarePro) return false;
    this.cleanBuffetStations.add(station);
    if (this.cleanBuffetStations.size >= 2) {
      this.sideTupperwarePro = true;
      return true;
    }
    return false;
  }

  public isSideQuestDone(id: BonusSideQuestId): boolean {
    if (id === 'sogok_parkir') return this.sideSogokParkir;
    if (id === 'selfie_pelaminan') return this.sideSelfiePelaminan;
    if (id === 'tupperware_pro') return this.sideTupperwarePro;
    return this.sideSouvenirVip;
  }

  public getCompletedSideQuestsCount(): number {
    return (
      (this.sideSogokParkir ? 1 : 0) +
      (this.sideSelfiePelaminan ? 1 : 0) +
      (this.sideTupperwarePro ? 1 : 0) +
      (this.sideSouvenirVip ? 1 : 0)
    );
  }

  public canTriggerViralExEnding(): boolean {
    return this.plotTwistDiscovered && this.carryingZuppa;
  }

  public hasAmplop(): boolean {
    return this.hasAmplopKosong;
  }

  public isCarryingZuppa(): boolean {
    return this.carryingZuppa;
  }

  public isWoHighAlert(): boolean {
    return this.woHighAlert;
  }

  public hasDisguiseTag(): boolean {
    return this.hasNameTagPanitia;
  }

  public canEatPlate(): boolean {
    return this.plateEatRemaining > 0.05;
  }

  public hasSirupShield(): boolean {
    return this.sirupShieldRemaining > 0.05;
  }

  public getMovementSpeedMultiplier(): number {
    return this.carryingZuppa ? 0.85 : 1.0;
  }

  public update(dt: number, isActivelyEating: boolean, isMovingNormally: boolean): void {
    if (isActivelyEating && this.plateEatRemaining > 0) {
      this.plateEatRemaining = Math.max(0, this.plateEatRemaining - dt);
    }

    if (this.sirupShieldRemaining > 0) {
      const drainScale = isMovingNormally ? 1.0 : 0.7;
      this.sirupShieldRemaining = Math.max(0, this.sirupShieldRemaining - dt * drainScale);
    }
  }

  private checkAct2To3Advance(): boolean {
    if (this.act === 2 && this.areAct2ObjectivesComplete()) {
      this.act = 3;
      return true;
    }
    return false;
  }

  public getSnapshot(): MissionSnapshot {
    const tr = i18nStore.t();
    const actMeta = tr.actTitles[this.act];

    let objectives: MissionObjectiveState[];

    if (this.act === 1) {
      objectives = [
        {
          id: 'infiltrate',
          icon: '🚪',
          label: tr.objInfiltrate,
          completed: this.completedInfiltrate,
          locked: false,
        },
      ];
    } else if (this.act === 2) {
      objectives = [
        {
          id: 'sate',
          icon: '🍢',
          label: tr.objSate,
          completed: this.completedSate,
          locked: false,
        },
        {
          id: 'rendang',
          icon: '🍛',
          label: tr.objRendang,
          completed: this.completedRendang,
          locked: false,
        },
        {
          id: 'nametag',
          icon: '🪪',
          label: tr.objNameTag,
          completed: this.hasNameTagPanitia,
          locked: false,
        },
        {
          id: 'kresek',
          icon: '🥡',
          label: tr.objKresek,
          completed: this.completedKresek,
          locked: false,
        },
      ];
    } else if (this.act === 3) {
      objectives = [
        {
          id: 'zuppa',
          icon: '🍲',
          label: tr.objZuppa,
          completed: this.completedZuppa,
          locked: false,
        },
      ];
    } else {
      objectives = [
        {
          id: 'distraction',
          icon: '⚡',
          label: tr.objDistraction,
          completed: this.completedDistraction,
          locked: false,
        },
        {
          id: 'escape',
          icon: '🎋',
          label: tr.objEscape,
          completed: this.completedEscape,
          locked: !this.completedDistraction,
        },
      ];
    }

    const isId = i18nStore.getLang() === 'id';
    const sideQuests: BonusSideQuestState[] = [
      {
        id: 'sogok_parkir',
        title: isId ? 'Sogok Kang Parkir' : 'Bribe Parking Guy',
        desc: isId
          ? 'Bawakan Es Sirup ke Kang Parkir (buka jalan pintas semak!)'
          : 'Bring Es Sirup to Kang Parkir (unlocks side-hedge shortcut!)',
        completed: this.sideSogokParkir,
      },
      {
        id: 'selfie_pelaminan',
        title: isId ? 'Selfie Nekat di Pelaminan' : 'Bold Stage Selfie',
        desc: isId
          ? 'Emote Pose Foto depan Pelaminan (Batik / Jas WO)'
          : 'Pose Foto emote in front of Pelaminan (Batik / WO Suit)',
        completed: this.sideSelfiePelaminan,
      },
      {
        id: 'tupperware_pro',
        title: isId ? 'Tupperware Pro' : 'Tupperware Pro',
        desc: isId
          ? 'Bungkus/cicipi 2 meja prasmanan tanpa ketahuan'
          : 'Pack/sample 2 buffet stations without alerting WO',
        completed: this.sideTupperwarePro,
      },
      {
        id: 'souvenir_vip',
        title: isId ? 'Bawa Pulang Souvenir' : 'Grab VIP Souvenir',
        desc: isId
          ? 'Ambil Kotak Souvenir VIP dekat Resepsionis'
          : 'Grab the shiny VIP Souvenir Box near Reception',
        completed: this.sideSouvenirVip,
      },
    ];

    return {
      act: this.act,
      actBadge: actMeta.badge,
      actTitle: actMeta.title,
      objectives,
      sideQuests,
      sideQuestsCompletedCount: this.getCompletedSideQuestsCount(),
      sideHedgeShortcutUnlocked: this.sideSogokParkir,
      allCoreComplete: this.areCoreObjectivesComplete(),
      canEscapeNow: this.canEscapeNow(),
      lockdownActive: this.lockdownActive,
      plotTwistDiscovered: this.plotTwistDiscovered,
      hasAmplopKosong: this.hasAmplopKosong,
      carryingZuppa: this.carryingZuppa,
      woHighAlert: this.woHighAlert,
      hasNameTagPanitia: this.hasNameTagPanitia,
      plateEatRemaining: this.plateEatRemaining,
      sirupShieldRemaining: this.sirupShieldRemaining,
    };
  }
}
