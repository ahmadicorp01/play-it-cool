import type { DisguiseId } from './DisguiseSystem';

export interface SuspicionFrameContext {
  dt: number;
  isSprintingNearNpc: boolean;
  inWoVisionCone: boolean;
  inVipZone: boolean;
  inKitchenZone?: boolean;
  hasNameTag: boolean;
  disguiseId?: DisguiseId;
  enforcerSpottedBluff?: boolean;
  carryingZuppa: boolean;
  isActivelyEating: boolean;
  isSeated?: boolean;
  sitCaughtMidChase?: boolean;
  isCrowdBlending?: boolean;
  hasSirupShield: boolean;
  isWalkingNormally: boolean;
  hasCoolDownBuff: boolean;
  isHiddenSafely?: boolean;
  dikaSpotted?: boolean;
}

export interface AmplopDropResult {
  comedyBackfire: boolean;
  message: string;
  deltaSuspicion: number;
}

/**
 * Tracks 0..100% Suspicion meter, WO Vision Cone rates, Sprint penalties,
 * Active Camouflage reductions (Piring Prasmanan eating, Gelas Es Sirup shield,
 * Kipas-Kipas buff), and Kotak Amplop one-time reset with 15% comedy RNG risk.
 */
export class SuspicionSystem {
  private value = 0;
  private peakValue = 0;
  private lastDeltaPerSec = 0;

  public reset(): void {
    this.value = 0;
    this.peakValue = 0;
    this.lastDeltaPerSec = 0;
  }

  public getValue(): number {
    return this.value;
  }

  public getPeakValue(): number {
    return this.peakValue;
  }

  public getDeltaPerSec(): number {
    return this.lastDeltaPerSec;
  }

  public isMaxed(): boolean {
    return this.value >= 100;
  }

  public setValue(next: number): void {
    this.value = Math.max(0, Math.min(100, next));
    if (this.value > this.peakValue) {
      this.peakValue = this.value;
    }
  }

  public addInstant(delta: number): number {
    this.setValue(this.value + delta);
    return this.value;
  }

  /**
   * Kotak Amplop one-time reception desk gamble:
   * - 85% chance: Resets suspicion to 0% immediately!
   * - 15% chance: Comedy backfire ("Kok enteng banget amplopnya?!") -> +25% spike!
   */
  public triggerKotakAmplopDrop(): AmplopDropResult {
    const backfire = Math.random() < 0.15;
    if (backfire) {
      this.addInstant(25);
      return {
        comedyBackfire: true,
        message: 'Kok enteng banget amplopnya?! (+25% Curiga!)',
        deltaSuspicion: 25,
      };
    }

    const prev = this.value;
    this.value = 0;
    return {
      comedyBackfire: false,
      message: 'Amplop masuk kotak! Kecurigaan reset ke 0%!',
      deltaSuspicion: -prev,
    };
  }

  public update(ctx: SuspicionFrameContext): void {
    let gainRate = 0;
    let dropRate = 0;

    // 1. Sprinting near any NPC (+10%/sec)
    if (ctx.isSprintingNearNpc) {
      gainRate += 10;
    }

    // 2. Standing inside a Staff WO's visible Vision Cone
    const disguise = ctx.disguiseId ?? 'batik_tamu';
    const isSeatedSafe = Boolean(ctx.isSeated && !ctx.sitCaughtMidChase);
    const hasLegalVip = ctx.hasNameTag || disguise === 'staff_wo';
    const hasLegalKitchen = disguise === 'kru_katering' || disguise === 'staff_wo';

    if (ctx.inWoVisionCone) {
      if (ctx.enforcerSpottedBluff) {
        // Kepala WO Enforcer spots fake staff_wo uniform fast!
        gainRate += 38;
      } else if (ctx.isActivelyEating || isSeatedSafe) {
        // Active Piring Prasmanan eating or sitting calmly on an empty chair: WO treats Budi as a legit guest!
        gainRate += 0;
      } else if (disguise === 'kru_katering' && ctx.inVipZone) {
        // "Loh koki kok masuk VIP?!" — apron in VIP Lounge triggers faster suspicion!
        gainRate += 55;
      } else if (disguise === 'kru_katering' && !ctx.inVipZone) {
        // 100% legal in Dapur Katering & carrying food plates/Tupperware right past regular WOs!
        gainRate += ctx.carryingZuppa ? 12 : 0;
      } else if (disguise === 'staff_wo') {
        // Legal in VIP Lounge & Kitchen against regular WOs (only Kepala WO enforcer spots bluff!)
        gainRate += ctx.carryingZuppa ? 8 : 0;
      } else {
        let coneRate = 18; // Normal detection rate (+18%/sec)

        if (ctx.inVipZone && !hasLegalVip) {
          // Trespassing in VIP zone without Name Tag or WO Suit (+45%/sec)
          coneRate = Math.max(coneRate, 45);
        } else if (ctx.inKitchenZone && !hasLegalKitchen) {
          // Trespassing in Dapur Katering in Batik Tamu (+32%/sec)
          coneRate = Math.max(coneRate, 32);
        }

        if (ctx.carryingZuppa) {
          // Carrying Zuppa VIP without eating/blending (+30%/sec)
          coneRate = Math.max(coneRate, 30);
        }

        // Gelas Es Sirup Walking Shield slows WO detection rate by 50% while walking normally
        if (ctx.hasSirupShield && ctx.isWalkingNormally) {
          coneRate *= 0.5;
        }
        // Crowd Blend ("Nimbrung") cuts WO cone suspicion by 60%
        if (ctx.isCrowdBlending) {
          coneRate *= 0.4;
        }

        gainRate += coneRate;
      }
    }

    // 2b. Spotted by Teman Kampus Kepo ("Dika") without Disguise/Hiding (+24%/sec)
    if (ctx.dikaSpotted && !ctx.isHiddenSafely) {
      gainRate += 24;
    }

    // 3. Kipas-Kipas buff cuts all suspicion gain by 50%
    if (ctx.hasCoolDownBuff && gainRate > 0) {
      gainRate *= 0.5;
    }

    // 4. Hiding (-18%/s), Sitting (-12%/s), Crowd Blend (-10%/s), Eating (-8%/s), or natural calm (-3.2%/s)
    if (ctx.isHiddenSafely) {
      dropRate += 18;
    } else if (isSeatedSafe) {
      dropRate += 12;
    } else if (ctx.isCrowdBlending) {
      dropRate += 10;
    } else if (ctx.isActivelyEating) {
      dropRate += 8;
    } else if (gainRate === 0) {
      // Gentle calm cooldown when acting naturally out of sight
      dropRate += 3.2;
    }

    const netRate = gainRate - dropRate;
    this.lastDeltaPerSec = netRate;
    this.setValue(this.value + netRate * ctx.dt);
  }
}
