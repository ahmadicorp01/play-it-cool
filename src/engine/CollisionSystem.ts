import type { ColliderBox, RectBounds } from '../types/game.types';

export interface CollisionResolution {
  x: number;
  z: number;
  collided: boolean;
}

/**
 * Lightweight, deterministic 2D Circle-vs-AABB collision engine with
 * multi-iteration normal projection for silky-smooth wall & corner sliding.
 */
export class CollisionSystem {
  private readonly boxes: ColliderBox[] = [];
  private worldBounds: RectBounds = {
    minX: -20,
    maxX: 20,
    minZ: -20,
    maxZ: 20,
  };

  public setWorldBounds(bounds: RectBounds): void {
    this.worldBounds = { ...bounds };
  }

  public clear(): void {
    this.boxes.length = 0;
  }

  public addBox(box: ColliderBox): void {
    this.boxes.push({ ...box });
  }

  public addCenteredBox(
    id: string,
    cx: number,
    cz: number,
    halfWidth: number,
    halfDepth: number,
    tag?: string,
  ): void {
    this.boxes.push({
      id,
      minX: cx - halfWidth,
      maxX: cx + halfWidth,
      minZ: cz - halfDepth,
      maxZ: cz + halfDepth,
      tag,
    });
  }

  public getBoxes(): readonly ColliderBox[] {
    return this.boxes;
  }

  public getWorldBounds(): RectBounds {
    return this.worldBounds;
  }

  /**
   * Resolves a moving circular footprint against world bounds and all static AABBs.
   * Pass an optional `out` object to avoid per-frame allocations in hot loops.
   */
  public resolveCircle(
    targetX: number,
    targetZ: number,
    radius: number,
    out?: CollisionResolution,
  ): CollisionResolution {
    let x = targetX;
    let z = targetZ;
    let collided = false;

    const minWorldX = this.worldBounds.minX + radius;
    const maxWorldX = this.worldBounds.maxX - radius;
    const minWorldZ = this.worldBounds.minZ + radius;
    const maxWorldZ = this.worldBounds.maxZ - radius;

    for (let iter = 0; iter < 3; iter++) {
      // Clamp to venue perimeter
      if (x < minWorldX) {
        x = minWorldX;
        collided = true;
      } else if (x > maxWorldX) {
        x = maxWorldX;
        collided = true;
      }
      if (z < minWorldZ) {
        z = minWorldZ;
        collided = true;
      } else if (z > maxWorldZ) {
        z = maxWorldZ;
        collided = true;
      }

      // Resolve Circle-vs-AABB overlaps
      for (let i = 0; i < this.boxes.length; i++) {
        const b = this.boxes[i];
        const closestX = x < b.minX ? b.minX : x > b.maxX ? b.maxX : x;
        const closestZ = z < b.minZ ? b.minZ : z > b.maxZ ? b.maxZ : z;

        const dx = x - closestX;
        const dz = z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          collided = true;
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            x += (dx / dist) * push;
            z += (dz / dist) * push;
          } else {
            // Center penetrated inside AABB: eject along shallowest axis
            const penLeft = Math.abs(x - b.minX);
            const penRight = Math.abs(b.maxX - x);
            const penTop = Math.abs(z - b.minZ);
            const penBottom = Math.abs(b.maxZ - z);
            const minPen = Math.min(penLeft, penRight, penTop, penBottom);

            if (minPen === penLeft) x = b.minX - radius;
            else if (minPen === penRight) x = b.maxX + radius;
            else if (minPen === penTop) z = b.minZ - radius;
            else z = b.maxZ + radius;
          }
        }
      }
    }

    if (out) {
      out.x = x;
      out.z = z;
      out.collided = collided;
      return out;
    }
    return { x, z, collided };
  }

  /**
   * Computes a unit outward normal pointing away from the nearest static AABB or world border.
   * Used by the 1.5s NPC Stuck Watchdog to smoothly nudge stuck NPCs clear of corners/walls.
   */
  public getNearestWallNormal(
    x: number,
    z: number,
    out: { x: number; z: number },
  ): boolean {
    let bestDistSq = 2.25; // Only care about walls/obstacles within 1.5m
    let nx = 0;
    let nz = 0;
    let found = false;

    // Check world bounds walls
    const dLeft = x - this.worldBounds.minX;
    if (dLeft * dLeft < bestDistSq) {
      bestDistSq = dLeft * dLeft;
      nx = 1;
      nz = 0;
      found = true;
    }
    const dRight = this.worldBounds.maxX - x;
    if (dRight * dRight < bestDistSq) {
      bestDistSq = dRight * dRight;
      nx = -1;
      nz = 0;
      found = true;
    }
    const dTop = z - this.worldBounds.minZ;
    if (dTop * dTop < bestDistSq) {
      bestDistSq = dTop * dTop;
      nx = 0;
      nz = 1;
      found = true;
    }
    const dBot = this.worldBounds.maxZ - z;
    if (dBot * dBot < bestDistSq) {
      bestDistSq = dBot * dBot;
      nx = 0;
      nz = -1;
      found = true;
    }

    // Check all static AABB colliders
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const closestX = x < b.minX ? b.minX : x > b.maxX ? b.maxX : x;
      const closestZ = z < b.minZ ? b.minZ : z > b.maxZ ? b.maxZ : z;
      const dx = x - closestX;
      const dz = z - closestZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        if (dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          nx = dx / d;
          nz = dz / d;
        } else {
          const cx = (b.minX + b.maxX) * 0.5;
          const cz = (b.minZ + b.maxZ) * 0.5;
          const ex = x - cx;
          const ez = z - cz;
          const el = Math.hypot(ex, ez) || 1;
          nx = ex / el;
          nz = ez / el;
        }
        found = true;
      }
    }

    out.x = nx;
    out.z = nz;
    return found;
  }

  /**
   * 2D segment-vs-AABB line-of-sight query (ready for Phase 3 stealth AI vision).
   */
  public hasLineOfSight(ax: number, az: number, bx: number, bz: number): boolean {
    const dx = bx - ax;
    const dz = bz - az;

    for (let i = 0; i < this.boxes.length; i++) {
      const box = this.boxes[i];
      // Low chairs, velvet ropes, parked motorcycles, and glass/barred Pos Satpam cell don't block eye-level line of sight
      if (
        box.tag === 'chairs' ||
        box.tag === 'vip_rope' ||
        box.tag === 'motorcycle' ||
        box.tag === 'jail_wall' ||
        box.tag === 'jail_gate'
      ) {
        continue;
      }

      if (this.segmentIntersectsAABB(ax, az, dx, dz, box)) {
        return false;
      }
    }
    return true;
  }

  /**
   * 2D segment-vs-AABB raycast against tall walls/partitions/pillars for TPS camera spring-arm.
   * Returns the smallest hit fraction `t` in [0, 1], or 1.0 if unobstructed.
   */
  public raycastWalls(ox: number, oz: number, dx: number, dz: number): number {
    let bestT = 1.0;

    for (let i = 0; i < this.boxes.length; i++) {
      const box = this.boxes[i];
      // Low furniture (chairs, velvet ropes, parked motorcycles, tables/buffet/crates) stay below eye/camera height
      if (
        box.tag === 'chairs' ||
        box.tag === 'vip_rope' ||
        box.tag === 'motorcycle' ||
        box.tag === 'crates'
      ) {
        continue;
      }

      const hitT = this.segmentIntersectFractionAABB(ox, oz, dx, dz, box);
      if (hitT !== null && hitT < bestT) {
        bestT = hitT;
      }
    }

    return bestT;
  }

  private segmentIntersectFractionAABB(
    ox: number,
    oz: number,
    dx: number,
    dz: number,
    box: ColliderBox,
  ): number | null {
    let tMin = 0;
    let tMax = 1;

    if (Math.abs(dx) < 1e-8) {
      if (ox < box.minX || ox > box.maxX) return null;
    } else {
      const invD = 1 / dx;
      let t1 = (box.minX - ox) * invD;
      let t2 = (box.maxX - ox) * invD;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }

    if (Math.abs(dz) < 1e-8) {
      if (oz < box.minZ || oz > box.maxZ) return null;
    } else {
      const invD = 1 / dz;
      let t1 = (box.minZ - oz) * invD;
      let t2 = (box.maxZ - oz) * invD;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }

    return tMin >= 0 && tMin <= 1 ? tMin : null;
  }

  private segmentIntersectsAABB(
    ox: number,
    oz: number,
    dx: number,
    dz: number,
    box: ColliderBox,
  ): boolean {
    let tMin = 0;
    let tMax = 1;

    if (Math.abs(dx) < 1e-8) {
      if (ox < box.minX || ox > box.maxX) return false;
    } else {
      const invD = 1 / dx;
      let t1 = (box.minX - ox) * invD;
      let t2 = (box.maxX - ox) * invD;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return false;
    }

    if (Math.abs(dz) < 1e-8) {
      if (oz < box.minZ || oz > box.maxZ) return false;
    } else {
      const invD = 1 / dz;
      let t1 = (box.minZ - oz) * invD;
      let t2 = (box.maxZ - oz) * invD;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return false;
    }

    return true;
  }
}
