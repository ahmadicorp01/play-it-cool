export interface SuspicionFrameContext {
  dt: number;
  isSprintingNearNpc: boolean;
  inWoVisionCone: boolean;
  inVipZone: boolean;
  hasNameTag: boolean;
  carryingZuppa: boolean;
  isActivelyEating: boolean;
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
    if (ctx.inWoVisionCone) {
      if (ctx.isActivelyEating) {
        // Active Piring Prasmanan eating: WO treats Budi as a legit guest!
        gainRate += 0;
      } else {
        let coneRate = 18; // Normal detection rate (+18%/sec)

        if (ctx.inVipZone && !ctx.hasNameTag) {
          // Trespassing in VIP zone without Name Tag Panitia (+45%/sec)
          coneRate = Math.max(coneRate, 45);
        }

        if (ctx.carryingZuppa) {
          // Carrying Zuppa VIP without eating/blending (+30%/sec)
          coneRate = Math.max(coneRate, 30);
        }

        // Gelas Es Sirup Walking Shield slows WO detection rate by 50% while walking normally
        if (ctx.hasSirupShield && ctx.isWalkingNormally) {
          coneRate *= 0.5;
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

    // 4. Hiding Spot (-18%/sec), Active Eating (-8%/sec), or calm natural cooldown (-3.2%/sec)
    if (ctx.isHiddenSafely) {
      dropRate += 18;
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
