const GAME_WIDTH = 1920;
const GAME_HEIGHT = 1080;
const WORLD_WIDTH = 4200;
const WORLD_HEIGHT = 4200;
const SAVE_PREFIX = "project_outbreak_profile_";
const MAX_ENEMIES = 135;
const MAX_HOSTILE_PROJECTILES = 90;
const MAX_HAZARD_ZONES = 6;
const MAX_CAPTURE_ZONES = 2;
const MAX_SUPPLY_CRATES = 14;
const MAX_TURRETS = 12;


function getDefaultProfileData() {
    return {
        passwordHash: "",
        createdAt: "",
        totalCoins: 0,
        bestLevel: 1,
        bestKills: 0,
        bestSurvival: 0,
        selectedCharacterId: "rookie",
        selectedWeaponId: "rifle",
        selectedDifficultyId: "normal",
        autoFireEnabled: false,
        musicEnabled: true,
        sfxEnabled: true,
        unlockedCharacters: {
            rookie: true
        },
        unlockedWeapons: {
            rifle: true
        },
        upgrades: {
            startCompanions: 0,
            damageLevel: 0,
            healthLevel: 0,
            speedLevel: 0,
            magnetLevel: 0,
            rangeLevel: 0,
            companionPowerLevel: 0,
            coinLevel: 0,
            xpLevel: 0,
            armorLevel: 0,
            regenLevel: 0,
            turretDiscountLevel: 0,
            startingPointsLevel: 0,
            grenadeLevel: 0,
            medkitLevel: 0,
            empLevel: 0,
            supplyLevel: 0,
            radarLevel: 0
        }
    };
}

function sanitizeProfileName(name) {
    return String(name || "").trim().replace(/\s+/g, " ").slice(0, 16);
}

function getProfileSaveKey(name) {
    return SAVE_PREFIX + encodeURIComponent(sanitizeProfileName(name));
}

function hashPassword(name, password) {
    // 本機遊戲用簡易雜湊，不是正式網站級資安。
    const source = `${sanitizeProfileName(name)}::${String(password || "")}`;
    let hash = 2166136261;

    for (let i = 0; i < source.length; i++) {
        hash ^= source.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }

    return (hash >>> 0).toString(16).padStart(8, "0");
}

function readProfileRaw(name) {
    try {
        const raw = window.localStorage.getItem(getProfileSaveKey(name));
        return raw ? JSON.parse(raw) : null;
    } catch (error) {
        console.warn("讀取帳號資料失敗：", error);
        return null;
    }
}

function writeProfileRaw(name, data) {
    try {
        window.localStorage.setItem(getProfileSaveKey(name), JSON.stringify(data));
        return true;
    } catch (error) {
        console.warn("寫入帳號資料失敗：", error);
        return false;
    }
}

function normalizeProfileData(raw) {
    const defaults = getDefaultProfileData();
    const parsed = raw && typeof raw === "object" ? raw : {};

    return {
        ...defaults,
        ...parsed,
        selectedCharacterId: parsed.selectedCharacterId || defaults.selectedCharacterId,
        selectedWeaponId: parsed.selectedWeaponId || defaults.selectedWeaponId,
        selectedDifficultyId: parsed.selectedDifficultyId || defaults.selectedDifficultyId,
        autoFireEnabled: typeof parsed.autoFireEnabled === "boolean" ? parsed.autoFireEnabled : defaults.autoFireEnabled,
        musicEnabled: typeof parsed.musicEnabled === "boolean" ? parsed.musicEnabled : defaults.musicEnabled,
        sfxEnabled: typeof parsed.sfxEnabled === "boolean" ? parsed.sfxEnabled : defaults.sfxEnabled,
        unlockedCharacters: {
            ...defaults.unlockedCharacters,
            ...(parsed.unlockedCharacters || {})
        },
        unlockedWeapons: {
            ...defaults.unlockedWeapons,
            ...(parsed.unlockedWeapons || {})
        },
        upgrades: {
            ...defaults.upgrades,
            ...(parsed.upgrades || {})
        }
    };
}

function distanceBetween(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
}

function circleRectOverlap(circleX, circleY, radius, rect) {
    const closestX = Phaser.Math.Clamp(circleX, rect.x, rect.x + rect.width);
    const closestY = Phaser.Math.Clamp(circleY, rect.y, rect.y + rect.height);
    return distanceBetween(circleX, circleY, closestX, closestY) <= radius;
}

function pointInsideRect(x, y, rect) {
    return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

function shortenText(value, maxLength = 12) {
    const text = String(value ?? "");
    if (text.length <= maxLength) return text;
    return text.slice(0, Math.max(0, maxLength - 1)) + "…";
}

function formatStatLine(parts) {
    return parts.filter(Boolean).join("｜");
}

function wrapCjkText(text, maxChars = 13) {
    const raw = String(text ?? "");
    const parts = raw.split(/([，。！？、,.!?:：；;])/);
    const lines = [];
    let current = "";

    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (!part) continue;

        if (current.length + part.length <= maxChars) {
            current += part;
        } else {
            if (current) lines.push(current);
            if (part.length <= maxChars) {
                current = part;
            } else {
                for (let j = 0; j < part.length; j += maxChars) {
                    const chunk = part.slice(j, j + maxChars);
                    if (j + maxChars >= part.length) {
                        current = chunk;
                    } else {
                        lines.push(chunk);
                    }
                }
            }
        }

        if (/^[，。！？、,.!?:：；;]$/.test(part)) {
            lines.push(current);
            current = "";
        }
    }

    if (current) lines.push(current);
    return lines.join("\n");
}

const CHARACTER_LIBRARY = {
    rookie: {
        id: "rookie",
        name: "新兵",
        desc: "平衡型角色，適合一開始遊玩。",
        cost: 0,
        color: 0x2e7d32,
        bonuses: { hp: 0, speed: 0, damage: 0, magnet: 0, fireRate: 1 }
    },
    scout: {
        id: "scout",
        name: "斥候",
        desc: "速度較快，吸取範圍較大，但生命較低。",
        cost: 180,
        color: 0x0277bd,
        bonuses: { hp: -15, speed: 60, damage: 0, magnet: 80, fireRate: 0.96 }
    },
    heavy: {
        id: "heavy",
        name: "重裝兵",
        desc: "生命與傷害較高，但移動較慢。",
        cost: 260,
        color: 0x6d4c41,
        bonuses: { hp: 45, speed: -35, damage: 5, magnet: 0, fireRate: 1.08 }
    },
    engineer: {
        id: "engineer",
        name: "工程師",
        desc: "砲臺更便宜，隊友與機械單位較強。",
        cost: 320,
        color: 0x00897b,
        bonuses: { hp: 10, speed: 10, damage: 0, magnet: 30, fireRate: 0.98, turretDiscount: 0.75, turretDamage: 1.35 }
    }
};

const WEAPON_LIBRARY = {
    rifle: {
        id: "rifle",
        name: "M4A1",
        desc: "穩定的全自動步槍，射速與傷害平均。",
        cost: 0,
        damage: 20,
        fireInterval: 0.12,
        bulletSpeed: 1180,
        bulletColor: 0xffe082,
        pellets: 1,
        spread: 0,
        maxLifeTime: 1.35
    },
    smg: {
        id: "smg",
        name: "蜂巢衝鋒槍",
        desc: "射速極快，但單發傷害較低。",
        cost: 220,
        damage: 12,
        fireInterval: 0.065,
        bulletSpeed: 1080,
        bulletColor: 0xa5d6a7,
        pellets: 1,
        spread: 0,
        maxLifeTime: 1.05
    },
    shotgun: {
        id: "shotgun",
        name: "破門霰彈槍",
        desc: "一次射出多發彈丸，近距離很強。",
        cost: 300,
        damage: 10,
        fireInterval: 0.48,
        bulletSpeed: 940,
        bulletColor: 0xffab91,
        pellets: 6,
        spread: 0.34,
        maxLifeTime: 0.58
    },
    sniper: {
        id: "sniper",
        name: "獵首者狙擊槍",
        desc: "射速慢，但傷害與射程極高。",
        cost: 420,
        damage: 72,
        fireInterval: 0.72,
        bulletSpeed: 1650,
        bulletColor: 0xce93d8,
        pellets: 1,
        spread: 0,
        maxLifeTime: 1.75
    }
};

const DIFFICULTY_LIBRARY = {
    easy: {
        id: "easy",
        name: "簡單",
        desc: "敵人較少，適合測試與練習。",
        enemyHealth: 0.75,
        enemyDamage: 0.75,
        enemySpeed: 0.88,
        spawnRate: 1.25,
        coinGain: 0.85,
        bossInterval: 38
    },
    normal: {
        id: "normal",
        name: "普通",
        desc: "標準難度。",
        enemyHealth: 1,
        enemyDamage: 1,
        enemySpeed: 1,
        spawnRate: 1,
        coinGain: 1,
        bossInterval: 32
    },
    hard: {
        id: "hard",
        name: "困難",
        desc: "敵人更強，金幣更多。",
        enemyHealth: 1.35,
        enemyDamage: 1.25,
        enemySpeed: 1.08,
        spawnRate: 0.75,
        coinGain: 1.35,
        bossInterval: 26
    },
    nightmare: {
        id: "nightmare",
        name: "惡夢",
        desc: "大量敵人與強力 Boss，金幣收益最高。",
        enemyHealth: 1.8,
        enemyDamage: 1.65,
        enemySpeed: 1.16,
        spawnRate: 0.55,
        coinGain: 1.8,
        bossInterval: 22
    }
};

function setFixedUI(gameObject, depth = 200) {
    gameObject.setScrollFactor(0);
    gameObject.setDepth(depth);
    return gameObject;
}

class Bullet extends Phaser.GameObjects.Ellipse {
    constructor(scene, x, y, angle, speed, damage, owner = "player", color = 0xffe082) {
        super(scene, x, y, 18, 6, color);

        this.velocityX = Math.cos(angle) * speed;
        this.velocityY = Math.sin(angle) * speed;
        this.damage = damage;
        this.lifeTime = 0;
        this.maxLifeTime = 1.4;
        this.radius = 5;
        this.owner = owner;

        this.setRotation(angle);
        this.setDepth(20);

        scene.add.existing(this);
    }

    updateBullet(deltaSeconds) {
        this.x += this.velocityX * deltaSeconds;
        this.y += this.velocityY * deltaSeconds;
        this.lifeTime += deltaSeconds;

        if (this.lifeTime >= this.maxLifeTime) {
            this.destroy();
        }

        if (
            this.x < -100 ||
            this.y < -100 ||
            this.x > WORLD_WIDTH + 100 ||
            this.y > WORLD_HEIGHT + 100
        ) {
            this.destroy();
        }
    }
}

class XPOrb extends Phaser.GameObjects.Container {
    constructor(scene, x, y, value) {
        super(scene, x, y);

        this.value = value;
        this.radius = 12;
        this.collectSpeed = 650;
        this.isBeingPulled = false;

        this.glow = scene.add.circle(0, 0, 18, 0x4fc3f7, 0.22);
        this.body = scene.add.circle(0, 0, this.radius, 0x4fc3f7, 0.95);
        this.body.setStrokeStyle(2, 0xe1f5fe);
        this.spark = scene.add.circle(0, -5, 4, 0xffffff, 0.85);

        this.add([this.glow, this.body, this.spark]);
        this.setDepth(13);

        scene.add.existing(this);

        scene.tweens.add({
            targets: [this.body, this.spark],
            scaleX: 1.15,
            scaleY: 1.15,
            duration: 420,
            yoyo: true,
            repeat: -1
        });
    }

    updateOrb(deltaSeconds, playerX, playerY, magnetRadius) {
        const dist = distanceBetween(this.x, this.y, playerX, playerY);

        if (dist <= magnetRadius) {
            this.isBeingPulled = true;
        }

        if (this.isBeingPulled) {
            const angle = Phaser.Math.Angle.Between(this.x, this.y, playerX, playerY);
            const speed = this.collectSpeed + Math.max(0, magnetRadius - dist) * 4;

            this.x += Math.cos(angle) * speed * deltaSeconds;
            this.y += Math.sin(angle) * speed * deltaSeconds;
        }

        return dist <= 28;
    }
}


class Coin extends Phaser.GameObjects.Container {
    constructor(scene, x, y, value) {
        super(scene, x, y);

        this.value = value;
        this.radius = 11;
        this.collectSpeed = 720;
        this.isBeingPulled = false;
        this.spinTimer = Phaser.Math.FloatBetween(0, Math.PI * 2);

        this.glow = scene.add.circle(0, 0, 18, 0xffd54f, 0.18);
        this.body = scene.add.circle(0, 0, this.radius, 0xffca28, 1);
        this.body.setStrokeStyle(2, 0xfff8e1);
        this.inner = scene.add.circle(-3, -3, 4, 0xfff59d, 0.95);
        this.mark = scene.add.text(0, 0, "$", {
            fontSize: "15px",
            color: "#5d3b00",
            fontStyle: "bold"
        }).setOrigin(0.5);

        this.add([this.glow, this.body, this.inner, this.mark]);
        this.setDepth(14);
        scene.add.existing(this);
    }

    updateCoin(deltaSeconds, playerX, playerY, magnetRadius) {
        this.spinTimer += deltaSeconds * 7;
        this.body.scaleX = 0.72 + Math.abs(Math.sin(this.spinTimer)) * 0.42;
        this.inner.scaleX = this.body.scaleX;
        this.mark.scaleX = this.body.scaleX;
        this.y += Math.sin(this.spinTimer * 1.3) * 0.14;

        const dist = distanceBetween(this.x, this.y, playerX, playerY);

        if (dist <= magnetRadius) {
            this.isBeingPulled = true;
        }

        if (this.isBeingPulled) {
            const angle = Phaser.Math.Angle.Between(this.x, this.y, playerX, playerY);
            const speed = this.collectSpeed + Math.max(0, magnetRadius - dist) * 4.5;
            this.x += Math.cos(angle) * speed * deltaSeconds;
            this.y += Math.sin(angle) * speed * deltaSeconds;
        }

        return dist <= 30;
    }
}

class Enemy extends Phaser.GameObjects.Container {
    constructor(scene, x, y, config) {
        super(scene, x, y);

        this.enemyType = config.type;
        this.maxHealth = config.health;
        this.health = config.health;
        this.speed = config.speed;
        this.damage = config.damage;
        this.radius = config.radius;
        this.xpValue = config.xpValue;
        this.baseColor = config.color;
        this.animTimer = Phaser.Math.FloatBetween(0, Math.PI * 2);

        this.shadow = scene.add.ellipse(0, this.radius * 0.74, this.radius * 2.05, this.radius * 0.78, 0x000000, 0.28);

        this.legLeft = scene.add.ellipse(-this.radius * 0.34, this.radius * 0.56, this.radius * 0.34, this.radius * 0.82, 0x3e4a35, 1);
        this.legLeft.setAngle(-8);
        this.legRight = scene.add.ellipse(this.radius * 0.22, this.radius * 0.6, this.radius * 0.34, this.radius * 0.78, 0x2f3f2d, 1);
        this.legRight.setAngle(12);

        this.armLeft = scene.add.ellipse(-this.radius * 0.76, 0, this.radius * 0.33, this.radius * 1.18, 0x7cb342, 1);
        this.armLeft.setAngle(-30);
        this.armRight = scene.add.ellipse(this.radius * 0.74, 0, this.radius * 0.33, this.radius * 1.18, 0x7cb342, 1);
        this.armRight.setAngle(35);

        this.bodyShape = scene.add.ellipse(0, this.radius * 0.15, this.radius * 1.45, this.radius * 1.65, config.color, 1);
        this.bodyShape.setStrokeStyle(3, config.strokeColor);

        this.shirt = scene.add.rectangle(0, this.radius * 0.16, this.radius * 1.05, this.radius * 0.9, 0x5d4037, 0.72);
        this.shirt.setAngle(6);
        this.rip1 = scene.add.triangle(-this.radius * 0.2, this.radius * 0.36, 0, 0, 12, 0, 3, 14, 0x263238, 0.8);
        this.rip2 = scene.add.triangle(this.radius * 0.24, this.radius * 0.05, 0, 0, 10, 2, 4, 16, 0x263238, 0.72);

        this.headPatch = scene.add.circle(0, -this.radius * 0.72, this.radius * 0.62, Phaser.Display.Color.GetColor(
            Math.max(0, ((config.color >> 16) & 255) - 18),
            Math.max(0, ((config.color >> 8) & 255) - 18),
            Math.max(0, (config.color & 255) - 18)
        ));
        this.headPatch.setStrokeStyle(2, 0xdcedc8, 0.55);

        this.hairPatch = scene.add.arc(-this.radius * 0.15, -this.radius * 1.02, this.radius * 0.42, 190, 350, false, 0x263238, 1);
        this.hairPatch.setStrokeStyle(5, 0x263238);

        this.eyeLeft = scene.add.circle(this.radius * 0.16, -this.radius * 0.79, this.radius * 0.13, 0xffebee);
        this.eyeRight = scene.add.circle(this.radius * 0.42, -this.radius * 0.72, this.radius * 0.11, 0xffebee);
        this.eyeDotLeft = scene.add.circle(this.radius * 0.18, -this.radius * 0.79, this.radius * 0.05, 0xc62828);
        this.eyeDotRight = scene.add.circle(this.radius * 0.43, -this.radius * 0.72, this.radius * 0.045, 0xc62828);

        this.mouth = scene.add.rectangle(this.radius * 0.27, -this.radius * 0.45, this.radius * 0.5, 5, 0x111111);
        this.tooth = scene.add.rectangle(this.radius * 0.34, -this.radius * 0.44, 4, 6, 0xffffff, 0.9);

        this.healthBarBack = scene.add.rectangle(0, -this.radius - 22, this.radius * 2.1, 6, 0x263238);
        this.healthBarFill = scene.add.rectangle(-this.radius * 1.05, -this.radius - 22, this.radius * 2.1, 6, 0xef5350);
        this.healthBarFill.setOrigin(0, 0.5);

        this.add([
            this.shadow,
            this.legLeft,
            this.legRight,
            this.armLeft,
            this.armRight,
            this.bodyShape,
            this.shirt,
            this.rip1,
            this.rip2,
            this.headPatch,
            this.hairPatch,
            this.eyeLeft,
            this.eyeRight,
            this.eyeDotLeft,
            this.eyeDotRight,
            this.mouth,
            this.tooth,
            this.healthBarBack,
            this.healthBarFill
        ]);

        this.setDepth(15);
        scene.add.existing(this);
    }

    updateEnemy(deltaSeconds, playerX, playerY, obstacles) {
        this.animTimer += deltaSeconds * 6;
        const bob = Math.sin(this.animTimer) * 1.8;
        const sway = Math.sin(this.animTimer * 1.2) * 7;

        this.bodyShape.y = this.radius * 0.15 + bob;
        this.shirt.y = this.radius * 0.16 + bob;
        this.rip1.y = bob;
        this.rip2.y = bob;

        this.headPatch.y = -this.radius * 0.72 + bob;
        this.hairPatch.y = -this.radius * 1.02 + bob;
        this.eyeLeft.y = -this.radius * 0.79 + bob;
        this.eyeRight.y = -this.radius * 0.72 + bob;
        this.eyeDotLeft.y = -this.radius * 0.79 + bob;
        this.eyeDotRight.y = -this.radius * 0.72 + bob;
        this.mouth.y = -this.radius * 0.45 + bob;
        this.tooth.y = -this.radius * 0.44 + bob;

        this.armLeft.angle = -30 + sway;
        this.armRight.angle = 35 - sway;
        this.legLeft.angle = -8 - sway * 0.45;
        this.legRight.angle = 12 + sway * 0.45;

        const angle = Phaser.Math.Angle.Between(this.x, this.y, playerX, playerY);
        const moveX = Math.cos(angle) * this.speed * deltaSeconds;
        const moveY = Math.sin(angle) * this.speed * deltaSeconds;

        const oldX = this.x;
        const oldY = this.y;

        this.x += moveX;
        if (this.isTouchingAnyObstacle(obstacles)) {
            this.x = oldX;
        }

        this.y += moveY;
        if (this.isTouchingAnyObstacle(obstacles)) {
            this.y = oldY;
        }

        this.rotation = angle;
    }

    isTouchingAnyObstacle(obstacles) {
        for (const obstacle of obstacles) {
            if (circleRectOverlap(this.x, this.y, this.radius, obstacle.bounds)) {
                return true;
            }
        }
        return false;
    }

    takeDamage(amount) {
        this.health -= amount;

        this.scene.tweens.add({
            targets: [this.bodyShape, this.headPatch, this.shirt],
            alpha: 0.4,
            duration: 45,
            yoyo: true
        });

        this.updateHealthBar();

        if (this.health <= 0) {
            this.destroy();
            return true;
        }

        return false;
    }

    updateHealthBar() {
        const ratio = Phaser.Math.Clamp(this.health / this.maxHealth, 0, 1);
        this.healthBarFill.width = this.radius * 2.1 * ratio;
    }
}

class Companion extends Phaser.GameObjects.Container {
    constructor(scene, slotIndex) {
        super(scene, scene.player.x, scene.player.y);

        this.slotIndex = slotIndex;
        this.orbitAngle = (Math.PI * 2 / 6) * slotIndex;
        this.orbitRadius = 92 + slotIndex * 10;

        this.damage = 13;
        this.fireInterval = 0.52;
        this.fireCooldown = Phaser.Math.FloatBetween(0.05, 0.35);
        this.bulletSpeed = 940;
        this.range = 620;
        this.hoverTimer = Phaser.Math.FloatBetween(0, Math.PI * 2);
        this.wingTimer = Phaser.Math.FloatBetween(0, Math.PI * 2);

        this.shadow = scene.add.ellipse(0, 22, 46, 15, 0x000000, 0.24);
        this.backGlow = scene.add.circle(0, 0, 28, 0x29b6f6, 0.18);

        this.leftWing = scene.add.triangle(-20, 0, 0, 0, -22, -12, -22, 12, 0x42a5f5, 0.95);
        this.leftWing.setStrokeStyle(2, 0xe3f2fd, 0.75);
        this.rightWing = scene.add.triangle(20, 0, 0, 0, 22, -12, 22, 12, 0x42a5f5, 0.95);
        this.rightWing.setStrokeStyle(2, 0xe3f2fd, 0.75);

        this.bodyShape = scene.add.ellipse(0, 0, 38, 30, 0x1e88e5, 1);
        this.bodyShape.setStrokeStyle(3, 0xe3f2fd);
        this.armorTop = scene.add.rectangle(0, -8, 26, 8, 0x90caf9, 0.95);
        this.armorTop.setStrokeStyle(1, 0xffffff, 0.55);

        this.lens = scene.add.circle(7, 0, 9, 0xe3f2fd, 1);
        this.lens.setStrokeStyle(2, 0x0d47a1);
        this.lensCore = scene.add.circle(9, 0, 4, 0x0d47a1, 1);

        this.antenna = scene.add.line(0, 0, -4, -17, -12, -30, 0xbbdefb, 1);
        this.antennaDot = scene.add.circle(-13, -31, 4, 0xfff176, 1);

        this.gunShape = scene.add.rectangle(25, 4, 34, 8, 0xbbdefb);
        this.gunShape.setOrigin(0.1, 0.5);
        this.gunShape.setStrokeStyle(2, 0xffffff, 0.65);
        this.gunTip = scene.add.rectangle(45, 4, 8, 5, 0xffffff, 1);

        this.add([
            this.shadow,
            this.backGlow,
            this.leftWing,
            this.rightWing,
            this.bodyShape,
            this.armorTop,
            this.lens,
            this.lensCore,
            this.antenna,
            this.antennaDot,
            this.gunShape,
            this.gunTip
        ]);

        this.setDepth(22);
        scene.add.existing(this);
    }

    updateCompanion(deltaSeconds, scene) {
        this.hoverTimer += deltaSeconds * 4;
        this.wingTimer += deltaSeconds * 12;
        this.orbitAngle += deltaSeconds * (1.35 + this.slotIndex * 0.08);

        const targetX = scene.player.x + Math.cos(this.orbitAngle) * this.orbitRadius;
        const targetY = scene.player.y + Math.sin(this.orbitAngle) * this.orbitRadius + Math.sin(this.hoverTimer) * 7;

        this.x = Phaser.Math.Linear(this.x, targetX, 0.12);
        this.y = Phaser.Math.Linear(this.y, targetY, 0.12);

        const wingScale = 0.88 + Math.abs(Math.sin(this.wingTimer)) * 0.34;
        this.leftWing.scaleY = wingScale;
        this.rightWing.scaleY = wingScale;
        this.backGlow.alpha = 0.13 + Math.abs(Math.sin(this.hoverTimer)) * 0.08;
        this.antennaDot.alpha = 0.65 + Math.abs(Math.sin(this.hoverTimer * 2)) * 0.35;

        const nearestEnemy = scene.findNearestEnemy(this.x, this.y, this.range);

        if (nearestEnemy) {
            const angle = Phaser.Math.Angle.Between(this.x, this.y, nearestEnemy.x, nearestEnemy.y);
            this.rotation = angle;
            this.fireCooldown -= deltaSeconds;

            if (this.fireCooldown <= 0) {
                this.fireCooldown = this.fireInterval;
                this.shoot(scene, angle);
            }
        } else {
            this.rotation = Phaser.Math.Angle.Between(this.x, this.y, scene.player.x, scene.player.y);
            this.fireCooldown -= deltaSeconds;
        }
    }

    shoot(scene, angle) {
        const muzzleX = this.x + Math.cos(angle) * 47;
        const muzzleY = this.y + Math.sin(angle) * 47;

        const bullet = new Bullet(
            scene,
            muzzleX,
            muzzleY,
            angle,
            this.bulletSpeed,
            this.damage,
            "companion",
            0x90caf9
        );

        bullet.maxLifeTime = 0.9;
        scene.bullets.push(bullet);

        const flash = scene.add.circle(muzzleX, muzzleY, 8, 0x90caf9, 0.92);
        flash.setDepth(45);

        scene.tweens.add({
            targets: flash,
            scaleX: 2.3,
            scaleY: 2.3,
            alpha: 0,
            duration: 95,
            onComplete: () => flash.destroy()
        });
    }

    upgrade() {
        this.damage += 4;
        this.fireInterval = Math.max(0.2, this.fireInterval - 0.06);
        this.range += 45;

        this.scene.tweens.add({
            targets: [this.bodyShape, this.lens, this.backGlow],
            scaleX: 1.35,
            scaleY: 1.35,
            duration: 130,
            yoyo: true
        });
    }
}




class HostileProjectile extends Phaser.GameObjects.Container {
    constructor(scene, x, y, angle, speed, damage, color = 0xb388ff) {
        super(scene, x, y);

        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.damage = damage;
        this.radius = 12;
        this.lifeTime = 0;
        this.maxLifeTime = 3.2;

        this.core = scene.add.circle(0, 0, 10, color, 0.95);
        this.core.setStrokeStyle(2, 0xffffff, 0.35);
        this.glow = scene.add.circle(0, 0, 20, color, 0.22);
        this.add([this.glow, this.core]);

        this.setDepth(60);
        scene.add.existing(this);

        scene.tweens.add({
            targets: this.glow,
            scaleX: 1.4,
            scaleY: 1.4,
            alpha: 0.08,
            duration: 280,
            yoyo: true,
            repeat: -1
        });
    }

    updateProjectile(deltaSeconds, obstacles) {
        this.lifeTime += deltaSeconds;
        this.x += this.vx * deltaSeconds;
        this.y += this.vy * deltaSeconds;

        if (
            this.lifeTime >= this.maxLifeTime ||
            this.x < -80 ||
            this.y < -80 ||
            this.x > WORLD_WIDTH + 80 ||
            this.y > WORLD_HEIGHT + 80
        ) {
            this.destroy();
            return;
        }

        for (const obstacle of obstacles) {
            if (circleRectOverlap(this.x, this.y, this.radius, obstacle.bounds)) {
                this.destroy();
                return;
            }
        }
    }
}

class SupplyCrate extends Phaser.GameObjects.Container {
    constructor(scene, x, y, value = 1) {
        super(scene, x, y);

        this.value = value;
        this.radius = 22;
        this.collectSpeed = 520;
        this.isBeingPulled = false;
        this.spin = Phaser.Math.FloatBetween(0, Math.PI * 2);

        this.shadow = scene.add.ellipse(0, 18, 52, 18, 0x000000, 0.28);
        this.box = scene.add.rectangle(0, 0, 38, 32, 0x8d6e63, 1);
        this.box.setStrokeStyle(3, 0xffcc80);
        this.lid = scene.add.rectangle(0, -11, 42, 10, 0xffb74d, 1);
        this.crossA = scene.add.rectangle(0, 0, 32, 5, 0xfff3e0, 0.85);
        this.crossB = scene.add.rectangle(0, 0, 5, 26, 0xfff3e0, 0.85);
        this.glow = scene.add.circle(0, 0, 34, 0xffc107, 0.14);

        this.add([this.shadow, this.glow, this.box, this.lid, this.crossA, this.crossB]);
        this.setDepth(21);
        scene.add.existing(this);

        scene.tweens.add({
            targets: this.glow,
            scaleX: 1.2,
            scaleY: 1.2,
            alpha: 0.28,
            duration: 620,
            yoyo: true,
            repeat: -1
        });
    }

    updateCrate(deltaSeconds, playerX, playerY, magnetRadius) {
        this.spin += deltaSeconds * 2;
        this.box.angle = Math.sin(this.spin) * 3;
        this.lid.angle = Math.sin(this.spin) * 3;

        const dist = distanceBetween(this.x, this.y, playerX, playerY);
        if (dist <= magnetRadius * 0.65) {
            this.isBeingPulled = true;
        }

        if (this.isBeingPulled) {
            const angle = Phaser.Math.Angle.Between(this.x, this.y, playerX, playerY);
            const speed = this.collectSpeed + Math.max(0, magnetRadius - dist) * 2.2;
            this.x += Math.cos(angle) * speed * deltaSeconds;
            this.y += Math.sin(angle) * speed * deltaSeconds;
        }

        return dist <= 34;
    }
}

class Turret extends Phaser.GameObjects.Container {
    constructor(scene, x, y, level = 1) {
        super(scene, x, y);

        this.level = level;
        this.radius = 30;
        this.range = 620 + level * 45;
        this.damage = Math.floor((15 + level * 5) * scene.characterTurretDamageMultiplier);
        this.fireInterval = Math.max(0.22, 0.62 - level * 0.055);
        this.fireCooldown = 0.15;
        this.bulletSpeed = 980 + level * 45;

        this.base = scene.add.circle(0, 0, 28, 0x455a64, 1);
        this.base.setStrokeStyle(4, 0xb0bec5);
        this.core = scene.add.circle(0, 0, 13, 0x4fc3f7, 1);
        this.barrel = scene.add.rectangle(31, 0, 46, 12, 0x90a4ae, 1);
        this.barrel.setOrigin(0.08, 0.5);
        this.glow = scene.add.circle(0, 0, 38, 0x4fc3f7, 0.12);

        this.add([this.glow, this.base, this.core, this.barrel]);
        this.setDepth(22);

        scene.add.existing(this);

        scene.tweens.add({
            targets: this.glow,
            alpha: 0.25,
            scaleX: 1.15,
            scaleY: 1.15,
            duration: 700,
            yoyo: true,
            repeat: -1
        });
    }

    updateTurret(deltaSeconds, scene) {
        this.fireCooldown -= deltaSeconds;

        const target = scene.findNearestEnemy(this.x, this.y, this.range);
        if (!target) {
            this.rotation += deltaSeconds * 0.8;
            return;
        }

        const angle = Phaser.Math.Angle.Between(this.x, this.y, target.x, target.y);
        this.rotation = angle;

        if (this.fireCooldown <= 0) {
            this.fireCooldown = this.fireInterval;

            const muzzleX = this.x + Math.cos(angle) * 52;
            const muzzleY = this.y + Math.sin(angle) * 52;

            const bullet = new Bullet(
                scene,
                muzzleX,
                muzzleY,
                angle,
                this.bulletSpeed,
                this.damage,
                "turret",
                0x4fc3f7
            );

            bullet.maxLifeTime = 0.95;
            scene.bullets.push(bullet);

            const flash = scene.add.circle(muzzleX, muzzleY, 7, 0x4fc3f7, 0.9);
            flash.setDepth(42);

            scene.tweens.add({
                targets: flash,
                scaleX: 2.3,
                scaleY: 2.3,
                alpha: 0,
                duration: 90,
                onComplete: () => flash.destroy()
            });
        }
    }

    upgrade() {
        this.level += 1;
        this.range += 55;
        this.damage += 7;
        this.fireInterval = Math.max(0.18, this.fireInterval - 0.05);

        this.scene.tweens.add({
            targets: [this.base, this.core],
            scaleX: 1.25,
            scaleY: 1.25,
            duration: 120,
            yoyo: true
        });
    }
}


class ProceduralAudio {
    constructor() {
        this.context = null;
        this.masterGain = null;
        this.musicGain = null;
        this.sfxGain = null;
        this.musicEnabled = true;
        this.sfxEnabled = true;
        this.musicTimer = null;
        this.chordIndex = 0;
        this.nextChordTime = 0;
    }

    init() {
        if (this.context) return true;

        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return false;

        try {
            this.context = new AudioContextClass();
            this.masterGain = this.context.createGain();
            this.musicGain = this.context.createGain();
            this.sfxGain = this.context.createGain();

            this.masterGain.gain.value = 0.88;
            this.musicGain.gain.value = 0.48;
            this.sfxGain.gain.value = 0.5;

            this.musicGain.connect(this.masterGain);
            this.sfxGain.connect(this.masterGain);
            this.masterGain.connect(this.context.destination);
            return true;
        } catch (error) {
            console.warn("Audio init failed:", error);
            return false;
        }
    }

    resume() {
        try {
            if (!this.init()) return;
            if (this.context.state === "suspended") {
                const result = this.context.resume();
                if (result && result.catch) {
                    result.catch(() => {});
                }
            }
        } catch (error) {
            console.warn("Audio resume failed:", error);
        }
    }

    setMusicEnabled(enabled) {
        this.musicEnabled = !!enabled;
        if (!this.musicEnabled) {
            this.stopMusic();
        } else {
            this.playMusic();
        }
    }

    setSfxEnabled(enabled) {
        this.sfxEnabled = !!enabled;
    }

    stopMusic() {
        if (this.musicTimer) {
            clearInterval(this.musicTimer);
            this.musicTimer = null;
        }
    }

    playMusic() {
        try {
            if (!this.musicEnabled) return;
            this.resume();
            if (!this.context || this.musicTimer) return;

            this.scheduleAmbientChord();
            this.musicTimer = setInterval(() => this.scheduleAmbientChord(), 2800);
        } catch (error) {
            console.warn("Music start failed:", error);
        }
    }

    scheduleAmbientChord() {
        if (!this.context || !this.musicEnabled) return;

        const now = this.context.currentTime;

        // Cafe-style soft jazz / bossa progression.
        // Gmaj7 -> Em7 -> Am7 -> D9
        const chords = [
            { bass: 98.00, notes: [196.00, 246.94, 293.66, 369.99, 493.88] },
            { bass: 82.41, notes: [164.81, 196.00, 246.94, 293.66, 392.00] },
            { bass: 110.00, notes: [220.00, 261.63, 329.63, 392.00, 523.25] },
            { bass: 73.42, notes: [146.83, 220.00, 261.63, 329.63, 440.00] }
        ];

        const chord = chords[this.chordIndex % chords.length];
        this.chordIndex += 1;

        // Warm electric-piano pad.
        for (let i = 0; i < chord.notes.length; i++) {
            const osc = this.context.createOscillator();
            const gain = this.context.createGain();
            const filter = this.context.createBiquadFilter();

            osc.type = i % 2 === 0 ? "triangle" : "sine";
            osc.frequency.value = chord.notes[i];

            filter.type = "lowpass";
            filter.frequency.value = 1350;
            filter.Q.value = 0.72;

            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.exponentialRampToValueAtTime(0.068 / (i + 1), now + 0.18);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.05);

            osc.connect(filter);
            filter.connect(gain);
            gain.connect(this.musicGain);

            osc.start(now);
            osc.stop(now + 3.15);
        }

        // Soft walking bass notes.
        const bassSteps = [chord.bass, chord.bass * 1.5, chord.bass * 1.25, chord.bass * 1.75];
        for (let i = 0; i < bassSteps.length; i++) {
            this.playTone(bassSteps[i], i * 0.62, 0.28, "sine", this.musicGain, 0.075);
        }

        // Bossa off-beat plucks.
        this.playTone(chord.notes[1] * 2, 0.34, 0.12, "triangle", this.musicGain, 0.052);
        this.playTone(chord.notes[2] * 2, 0.96, 0.12, "triangle", this.musicGain, 0.044);
        this.playTone(chord.notes[3] * 2, 1.58, 0.14, "triangle", this.musicGain, 0.05);
        this.playTone(chord.notes[4], 2.16, 0.16, "triangle", this.musicGain, 0.046);

        // Tiny cup/bell accent, very soft.
        if (this.chordIndex % 3 === 0) {
            this.playTone(1046.5, 0.06, 0.18, "sine", this.musicGain, 0.03);
            this.playTone(1318.5, 0.12, 0.20, "sine", this.musicGain, 0.022);
        }

        this.playCafeBrush(now);
    }

    playCafeBrush(now) {
        if (!this.context || !this.musicEnabled) return;

        const makeBrush = (offset, volume, frequency) => {
            const sampleRate = this.context.sampleRate;
            const duration = 0.055;
            const buffer = this.context.createBuffer(1, Math.floor(sampleRate * duration), sampleRate);
            const data = buffer.getChannelData(0);

            for (let i = 0; i < data.length; i++) {
                data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
            }

            const source = this.context.createBufferSource();
            const filter = this.context.createBiquadFilter();
            const gain = this.context.createGain();
            const t = now + offset;

            filter.type = "highpass";
            filter.frequency.value = frequency;

            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.exponentialRampToValueAtTime(volume, t + 0.008);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

            source.buffer = buffer;
            source.connect(filter);
            filter.connect(gain);
            gain.connect(this.musicGain);
            source.start(t);
            source.stop(t + duration + 0.02);
        };

        // Brush rhythm: soft cafe percussion, not battle music.
        makeBrush(0.02, 0.024, 2100);
        makeBrush(0.70, 0.016, 2600);
        makeBrush(1.38, 0.022, 2200);
        makeBrush(2.06, 0.016, 2800);
    }

    playTone(freq, startOffset = 0, duration = 0.12, type = "sine", output = null, volume = 0.12) {
        if (!this.context) return;

        const now = this.context.currentTime + startOffset;
        const osc = this.context.createOscillator();
        const gain = this.context.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(gain);
        gain.connect(output || this.sfxGain);

        osc.start(now);
        osc.stop(now + duration + 0.03);
    }

    playNoise(duration = 0.12, volume = 0.1, filterFrequency = 900) {
        if (!this.context) return;

        const sampleRate = this.context.sampleRate;
        const buffer = this.context.createBuffer(1, Math.max(1, Math.floor(sampleRate * duration)), sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const source = this.context.createBufferSource();
        const filter = this.context.createBiquadFilter();
        const gain = this.context.createGain();
        const now = this.context.currentTime;

        filter.type = "lowpass";
        filter.frequency.value = filterFrequency;

        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        source.buffer = buffer;
        source.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        source.start(now);
        source.stop(now + duration);
    }

    sfx(name) {
        try {
            if (!this.sfxEnabled) return;
            this.resume();
            if (!this.context) return;

            switch (name) {
            case "button":
                this.playTone(520, 0, 0.06, "triangle", this.sfxGain, 0.09);
                this.playTone(760, 0.035, 0.08, "sine", this.sfxGain, 0.055);
                break;
            case "shoot":
                this.playNoise(0.045, 0.055, 1800);
                this.playTone(190, 0, 0.055, "square", this.sfxGain, 0.035);
                break;
            case "coin":
                this.playTone(880, 0, 0.08, "sine", this.sfxGain, 0.09);
                this.playTone(1320, 0.055, 0.12, "sine", this.sfxGain, 0.06);
                break;
            case "level":
                this.playTone(523.25, 0, 0.12, "sine", this.sfxGain, 0.08);
                this.playTone(659.25, 0.10, 0.12, "sine", this.sfxGain, 0.08);
                this.playTone(783.99, 0.20, 0.18, "sine", this.sfxGain, 0.08);
                break;
            case "hurt":
                this.playTone(130, 0, 0.16, "sawtooth", this.sfxGain, 0.08);
                break;
            case "explosion":
                this.playNoise(0.32, 0.18, 520);
                this.playTone(82, 0, 0.25, "sawtooth", this.sfxGain, 0.08);
                break;
            case "boss":
                this.playTone(92, 0, 0.45, "sawtooth", this.sfxGain, 0.14);
                this.playTone(138, 0.1, 0.38, "sawtooth", this.sfxGain, 0.1);
                break;
            case "crate":
                this.playTone(392, 0, 0.12, "triangle", this.sfxGain, 0.08);
                this.playTone(587, 0.1, 0.16, "triangle", this.sfxGain, 0.07);
                break;
            default:
                this.playTone(440, 0, 0.08, "sine", this.sfxGain, 0.05);
        }
        } catch (error) {
            console.warn("Audio sfx failed:", error);
        }
    }}

function getLeaderboardEntries(limit = 6) {
    const entries = [];

    try {
        for (let i = 0; i < window.localStorage.length; i++) {
            const key = window.localStorage.key(i);
            if (!key || !key.startsWith(SAVE_PREFIX)) continue;

            const raw = window.localStorage.getItem(key);
            if (!raw) continue;

            const data = normalizeProfileData(JSON.parse(raw));
            const name = decodeURIComponent(key.replace(SAVE_PREFIX, "")) || "未知玩家";

            entries.push({
                name,
                bestSurvival: Number(data.bestSurvival) || 0,
                bestKills: Number(data.bestKills) || 0,
                bestLevel: Number(data.bestLevel) || 1,
                totalCoins: Number(data.totalCoins) || 0
            });
        }
    } catch (error) {
        console.warn("讀取排行榜失敗：", error);
    }

    entries.sort((a, b) => {
        if (b.bestSurvival !== a.bestSurvival) return b.bestSurvival - a.bestSurvival;
        if (b.bestKills !== a.bestKills) return b.bestKills - a.bestKills;
        return b.bestLevel - a.bestLevel;
    });

    return entries.slice(0, limit);
}

class GameScene extends Phaser.Scene {
    constructor() {
        super("GameScene");

        this.player = null;
        this.playerBody = null;
        this.playerHead = null;
        this.playerWeapon = null;
        this.playerShadow = null;
        this.playerFeetLeft = null;
        this.playerFeetRight = null;
        this.playerArmLeft = null;
        this.playerArmRight = null;
        this.playerHair = null;
        this.playerFace = null;

        this.keys = null;

        this.bullets = [];
        this.enemies = [];
        this.obstacles = [];
        this.xpOrbs = [];
        this.coins = [];
        this.supplyCrates = [];
        this.companions = [];
        this.turrets = [];

        this.crosshair = null;
        this.uiPanel = null;
        this.ammoText = null;
        this.weaponText = null;
        this.statusText = null;
        this.fpsText = null;
        this.killText = null;
        this.healthText = null;
        this.levelText = null;
        this.coinText = null;
        this.mapText = null;
        this.xpBarBack = null;
        this.xpBarFill = null;

        this.upgradeOverlayObjects = [];
        this.gameOverObjects = [];
        this.isChoosingUpgrade = false;
        this.isGameOver = false;

        this.selectedCharacterId = "rookie";
        this.selectedWeaponId = "rifle";
        this.selectedDifficultyId = "normal";
        this.autoFireEnabled = false;

        this.playerSpeed = 340;
        this.playerRadius = 28;
        this.playerMaxHealth = 100;
        this.playerHealth = 100;
        this.playerInvincibleTimer = 0;
        this.magnetRadius = 145;
        this.coinGainMultiplier = 1;
        this.xpGainMultiplier = 1;
        this.damageReduction = 0;
        this.regenRate = 0;
        this.regenCarry = 0;
        this.survivalTime = 0;
        this.bossWarningTimer = 0;
        this.bossSceneActive = false;
        this.bossOverlay = null;
        this.bossVignette = null;
        this.bossWarningText = null;
        this.bossPulseTimer = 0;

        this.grenadeCooldown = 0;
        this.grenadeCooldownMax = 8.0;
        this.grenadeDamage = 120;
        this.grenadeRadius = 170;

        this.medkitCooldown = 0;
        this.medkitCooldownMax = 16.0;
        this.medkitHeal = 45;

        this.empCooldown = 0;
        this.empCooldownMax = 14.0;
        this.empDamage = 55;
        this.empRadius = 260;

        this.supplyDropChance = 0.04;
        this.radarRange = 900;
        this.activeQuest = null;
        this.questCompletedCount = 0;

        this.sessionPoints = 0;
        this.turretBaseCost = 80;
        this.turretCost = 80;
        this.characterTurretDamageMultiplier = 1;

        this.level = 1;
        this.currentXP = 0;
        this.requiredXP = 60;

        this.weaponName = "M4A1 Manual";
        this.weaponDamage = 20;
        this.bulletSpeed = 1180;
        this.fireInterval = 0.12;
        this.fireCooldown = 0;
        this.autoAttackRange = 0;
        this.weaponPellets = 1;
        this.weaponSpread = 0;
        this.weaponBulletColor = 0xffe082;
        this.weaponBulletLifeTime = 1.35;
        this.currentCharacter = CHARACTER_LIBRARY.rookie;
        this.currentWeapon = WEAPON_LIBRARY.rifle;
        this.currentDifficulty = DIFFICULTY_LIBRARY.normal;

        this.maxAmmo = Infinity;
        this.currentAmmo = Infinity;
        this.reserveAmmo = Infinity;

        this.reloadDuration = 0;
        this.reloadTimer = 0;
        this.isReloading = false;

        this.enemySpawnTimer = 0;
        this.enemySpawnInterval = 1.0;
        this.killCount = 0;
        this.waveTimer = 0;
        this.wave = 1;
        this.bossTimer = 0;
        this.bossCount = 0;

        this.sessionCoins = 0;
        this.totalCoins = 0;
        this.bestLevel = 1;
        this.bestKills = 0;

        this.walkTimer = 0;

        this.isInMenu = true;
        this.isAuthenticated = false;
        this.profileName = "";
        this.profileData = getDefaultProfileData();
        this.audio = new ProceduralAudio();
        this.musicEnabled = true;
        this.sfxEnabled = true;
        this.musicButton = null;
        this.musicButtonText = null;
        this.sfxButton = null;
        this.sfxButtonText = null;
        this.leaderboardText = null;
        this.menuLoadoutText = null;
        this.autoFireButton = null;
        this.autoFireButtonText = null;
        this.menuObjects = [];
        this.shopRows = [];
        this.menuNameText = null;
        this.menuCoinText = null;
        this.menuRecordText = null;
        this.shopStatusText = null;
        this.musicButton = null;
        this.musicButtonText = null;
        this.sfxButton = null;
        this.sfxButtonText = null;
        this.leaderboardText = null;
        this.menuLoadoutText = null;
        this.autoFireButton = null;
        this.autoFireButtonText = null;
        this.playerStartX = WORLD_WIDTH / 2;
        this.playerStartY = WORLD_HEIGHT / 2;
    }

    create() {
        this.resetRunState();

        this.cameras.main.setBackgroundColor("#203229");
        this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

        this.createWorldBackground();
        this.createObstacles();

        const safeStart = this.findSafePositionNear(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, this.playerRadius + 22);
        this.playerStartX = safeStart.x;
        this.playerStartY = safeStart.y;

        this.createPlayer();
        this.createInput();
        this.createCrosshair();
        this.createHUD();

        this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
        this.cameras.main.setZoom(1);

        this.isInMenu = true;
        this.input.setDefaultCursor("default");
        this.showStartShopScreen();
    }

    resetRunState() {
        this.player = null;
        this.bullets = [];
        this.enemies = [];
        this.obstacles = [];
        this.xpOrbs = [];
        this.coins = [];
        this.supplyCrates = [];
        this.hostileProjectiles = [];
        this.hazardZones = [];
        this.captureZones = [];
        this.companions = [];
        this.turrets = [];
        this.upgradeOverlayObjects = [];
        this.gameOverObjects = [];
        this.isChoosingUpgrade = false;
        this.isGameOver = false;

        this.selectedCharacterId = "rookie";
        this.selectedWeaponId = "rifle";
        this.selectedDifficultyId = "normal";
        this.autoFireEnabled = false;

        this.playerSpeed = 340;
        this.playerRadius = 28;
        this.playerMaxHealth = 100;
        this.playerHealth = 100;
        this.playerInvincibleTimer = 0;
        this.magnetRadius = 145;
        this.coinGainMultiplier = 1;
        this.xpGainMultiplier = 1;
        this.damageReduction = 0;
        this.regenRate = 0;
        this.regenCarry = 0;
        this.survivalTime = 0;
        this.bossWarningTimer = 0;
        this.bossSceneActive = false;
        this.bossOverlay = null;
        this.bossVignette = null;
        this.bossWarningText = null;
        this.bossPulseTimer = 0;

        this.grenadeCooldown = 0;
        this.grenadeCooldownMax = 8.0;
        this.grenadeDamage = 120;
        this.grenadeRadius = 170;

        this.medkitCooldown = 0;
        this.medkitCooldownMax = 16.0;
        this.medkitHeal = 45;

        this.empCooldown = 0;
        this.empCooldownMax = 14.0;
        this.empDamage = 55;
        this.empRadius = 260;

        this.supplyDropChance = 0.04;
        this.radarRange = 900;
        this.activeQuest = null;
        this.questCompletedCount = 0;

        this.nextRunEventIn = 22;
        this.runEventTimer = 0;
        this.runtimeErrorCount = 0;
        this.currentRunEvent = "戰局穩定";
        this.eventPulseTimer = 0;
        this.captureCompletedCount = 0;
        this.hazardDamageTimer = 0;

        this.sessionPoints = 0;
        this.turretBaseCost = 80;
        this.turretCost = 80;
        this.characterTurretDamageMultiplier = 1;

        this.level = 1;
        this.currentXP = 0;
        this.requiredXP = 60;

        this.weaponName = "M4A1 Manual";
        this.weaponDamage = 20;
        this.bulletSpeed = 1180;
        this.fireInterval = 0.12;
        this.fireCooldown = 0;
        this.autoAttackRange = 0;

        this.enemySpawnTimer = 0;
        this.enemySpawnInterval = 1.0;
        this.killCount = 0;
        this.waveTimer = 0;
        this.wave = 1;
        this.bossTimer = 0;
        this.bossCount = 0;
        this.sessionCoins = 0;
        this.walkTimer = 0;

        this.isInMenu = true;
        this.menuObjects = [];
        this.shopRows = [];
        this.menuNameText = null;
        this.menuCoinText = null;
        this.menuRecordText = null;
        this.shopStatusText = null;
        this.playerStartX = WORLD_WIDTH / 2;
        this.playerStartY = WORLD_HEIGHT / 2;
    }

    getSaveKey() {
        if (!this.profileName) {
            return null;
        }
        return getProfileSaveKey(this.profileName);
    }

    loadSaveData(name = this.profileName) {
        this.profileName = sanitizeProfileName(name);
        this.profileData = getDefaultProfileData();

        if (!this.profileName) {
            this.totalCoins = 0;
            this.bestLevel = 1;
            this.bestKills = 0;
            this.bestSurvival = 0;
            return;
        }

        try {
            const raw = window.localStorage.getItem(this.getSaveKey());
            if (raw) {
                const parsed = JSON.parse(raw);
                this.profileData = normalizeProfileData(parsed);
            }
        } catch (error) {
            console.warn("讀取角色存檔失敗：", error);
            this.profileData = getDefaultProfileData();
        }

        this.totalCoins = Number(this.profileData.totalCoins) || 0;
        this.bestLevel = Number(this.profileData.bestLevel) || 1;
        this.bestKills = Number(this.profileData.bestKills) || 0;
        this.bestSurvival = Number(this.profileData.bestSurvival) || 0;
        this.selectedCharacterId = this.profileData.selectedCharacterId || "rookie";
        this.selectedWeaponId = this.profileData.selectedWeaponId || "rifle";
        this.selectedDifficultyId = this.profileData.selectedDifficultyId || "normal";
        this.autoFireEnabled = !!this.profileData.autoFireEnabled;
        this.musicEnabled = this.profileData.musicEnabled !== false;
        this.sfxEnabled = this.profileData.sfxEnabled !== false;
        if (this.audio) {
            this.audio.setMusicEnabled(this.musicEnabled);
            this.audio.setSfxEnabled(this.sfxEnabled);
        }
    }

    saveData() {
        if (!this.profileName) {
            return;
        }

        this.bestLevel = Math.max(this.bestLevel, this.level);
        this.bestKills = Math.max(this.bestKills, this.killCount);
        this.bestSurvival = Math.max(this.bestSurvival || 0, Math.floor(this.survivalTime || 0));

        this.profileData.totalCoins = this.totalCoins;
        this.profileData.bestLevel = this.bestLevel;
        this.profileData.bestKills = this.bestKills;
        this.profileData.bestSurvival = this.bestSurvival;
        this.profileData.selectedCharacterId = this.selectedCharacterId;
        this.profileData.selectedWeaponId = this.selectedWeaponId;
        this.profileData.selectedDifficultyId = this.selectedDifficultyId;
        this.profileData.autoFireEnabled = !!this.autoFireEnabled;
        this.profileData.musicEnabled = !!this.musicEnabled;
        this.profileData.sfxEnabled = !!this.sfxEnabled;

        try {
            window.localStorage.setItem(this.getSaveKey(), JSON.stringify(this.profileData));
        } catch (error) {
            console.warn("寫入角色存檔失敗：", error);
        }
    }

    update(_, delta) {
        try {
            const deltaSeconds = Math.min(0.05, delta / 1000);

            if (this.isGameOver || this.playerHealth <= 0) {
                return;
            }

            if (this.isInMenu) {
                this.updateCrosshair();
                this.updateHUD();
                return;
            }

            if (this.isChoosingUpgrade) {
                this.updateCrosshair();
                this.updateHUD();
                return;
            }

            this.survivalTime += deltaSeconds;
            this.waveTimer += deltaSeconds;
            this.bossTimer += deltaSeconds;
            this.updateSkillCooldowns(deltaSeconds);
            this.updateRegen(deltaSeconds);
            this.updateBossScene(deltaSeconds);
            this.updateRunEvents(deltaSeconds);
            this.updateHazardZones(deltaSeconds);
            this.updateCaptureZones(deltaSeconds);
            this.updateQuestProgress();

            if (this.waveTimer >= 30) {
                this.waveTimer = 0;
                this.wave += 1;
                this.enemySpawnInterval = Math.max(0.25, this.enemySpawnInterval - 0.08);
            }

            const difficulty = DIFFICULTY_LIBRARY[this.selectedDifficultyId] || DIFFICULTY_LIBRARY.normal;
            if (this.bossTimer >= difficulty.bossInterval) {
                this.bossTimer = 0;
                this.spawnBossNearPlayer();
            }

            if (Phaser.Input.Keyboard.JustDown(this.keys.T)) {
                this.buyTurretInRun();
            }

            if (Phaser.Input.Keyboard.JustDown(this.keys.F)) {
                this.toggleAutoFire();
            }

            if (Phaser.Input.Keyboard.JustDown(this.keys.ONE)) {
                this.useGrenadeSkill();
            }

            if (Phaser.Input.Keyboard.JustDown(this.keys.TWO)) {
                this.useMedkitSkill();
            }

            if (Phaser.Input.Keyboard.JustDown(this.keys.THREE)) {
                this.useEmpSkill();
            }

            if (this.playerInvincibleTimer > 0) {
                this.playerInvincibleTimer -= deltaSeconds;
            }

            this.updatePlayerMovement(deltaSeconds);
            this.updatePlayerAim();
            this.updateWeapon(deltaSeconds);
            this.updateBullets(deltaSeconds);
            this.updateHostileProjectiles(deltaSeconds);
            this.updateEnemies(deltaSeconds);
            this.updateCompanions(deltaSeconds);
            this.updateTurrets(deltaSeconds);
            this.updateXPOrbs(deltaSeconds);
            this.updateCoins(deltaSeconds);
            this.updateSupplyCrates(deltaSeconds);
            this.updateSpawning(deltaSeconds);
            this.checkBulletEnemyCollisions();
            this.checkBulletObstacleCollisions();
            this.checkPlayerEnemyCollisions();
            this.checkPlayerProjectileCollisions();
            this.updateDepthSorting();
            this.updateCrosshair();
            this.updateMinimap();
            this.updateHUD();
        } catch (error) {
            this.runtimeErrorCount = (this.runtimeErrorCount || 0) + 1;
            console.error("Project Outbreak runtime error:", error);

            if (this.runtimeErrorCount <= 3) {
                this.createUpgradeToast("系統偵測到卡頓，已自動清理場上事件");
            }

            this.hostileProjectiles = [];
            this.hazardZones = [];
            this.captureZones = [];
            this.supplyCrates = this.safeArray(this.supplyCrates).slice(0, 4);
            this.enemies = this.safeArray(this.enemies).filter((enemy) => enemy && enemy.active).slice(0, 60);
        }
    }

    isCircleBlocked(x, y, radius) {
        if (x < radius || y < radius || x > WORLD_WIDTH - radius || y > WORLD_HEIGHT - radius) {
            return true;
        }

        for (const obstacle of this.obstacles) {
            if (circleRectOverlap(x, y, radius, obstacle.bounds)) {
                return true;
            }
        }

        return false;
    }

    findSafePositionNear(preferredX, preferredY, radius) {
        const startX = Phaser.Math.Clamp(preferredX, radius, WORLD_WIDTH - radius);
        const startY = Phaser.Math.Clamp(preferredY, radius, WORLD_HEIGHT - radius);

        if (!this.isCircleBlocked(startX, startY, radius)) {
            return { x: startX, y: startY };
        }

        for (let ring = 1; ring <= 32; ring++) {
            const distance = ring * 70;
            const steps = Math.max(12, ring * 8);

            for (let i = 0; i < steps; i++) {
                const angle = (Math.PI * 2 * i) / steps;
                const x = Phaser.Math.Clamp(startX + Math.cos(angle) * distance, radius, WORLD_WIDTH - radius);
                const y = Phaser.Math.Clamp(startY + Math.sin(angle) * distance, radius, WORLD_HEIGHT - radius);

                if (!this.isCircleBlocked(x, y, radius)) {
                    return { x, y };
                }
            }
        }

        return { x: radius + 40, y: radius + 40 };
    }

    ensureGuestProfile() {
        if (this.isAuthenticated && this.profileName) {
            return;
        }

        const guestName = "Guest";
        const existing = readProfileRaw(guestName);

        this.profileName = guestName;
        this.profileData = existing ? normalizeProfileData(existing) : getDefaultProfileData();

        if (!existing) {
            this.profileData.createdAt = new Date().toISOString();
            this.profileData.passwordHash = "";
            writeProfileRaw(guestName, this.profileData);
        }

        this.totalCoins = Number(this.profileData.totalCoins) || 0;
        this.bestLevel = Number(this.profileData.bestLevel) || 1;
        this.bestKills = Number(this.profileData.bestKills) || 0;
        this.bestSurvival = Number(this.profileData.bestSurvival) || 0;
        this.selectedCharacterId = this.profileData.selectedCharacterId || "rookie";
        this.selectedWeaponId = this.profileData.selectedWeaponId || "rifle";
        this.selectedDifficultyId = this.profileData.selectedDifficultyId || "normal";
        this.autoFireEnabled = !!this.profileData.autoFireEnabled;
        this.musicEnabled = this.profileData.musicEnabled !== false;
        this.sfxEnabled = this.profileData.sfxEnabled !== false;
        this.isAuthenticated = true;
    }

    clearFloatingPanel() {
        if (this.floatingPanelObjects) {
            for (const obj of this.floatingPanelObjects) {
                if (obj && obj.destroy) obj.destroy();
            }
        }
        this.floatingPanelObjects = [];
    }

    getTitleProfileStats() {
        if (this.isAuthenticated && this.profileName) {
            return {
                name: this.profileName,
                bestLevel: this.bestLevel || 1,
                bestSurvival: this.bestSurvival || 0,
                bestKills: this.bestKills || 0,
                totalCoins: this.totalCoins || 0
            };
        }

        const guestRaw = readProfileRaw("Guest");
        const guest = guestRaw ? normalizeProfileData(guestRaw) : getDefaultProfileData();

        return {
            name: "Guest",
            bestLevel: Number(guest.bestLevel) || 1,
            bestSurvival: Number(guest.bestSurvival) || 0,
            bestKills: Number(guest.bestKills) || 0,
            totalCoins: Number(guest.totalCoins) || 0
        };
    }

    showStartShopScreen() {
        this.clearMenuObjects();
        this.clearFloatingPanel();
        this.input.setDefaultCursor("default");

        const overlay = [];
        const stats = this.getTitleProfileStats();

        const shade = setFixedUI(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x050807, 0.86), 700);

        const centerPanel = setFixedUI(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 20, 740, 860, 0x0c1511, 0.72), 701);
        centerPanel.setStrokeStyle(3, 0x9ccc65, 0.16);

        const titleShadow = setFixedUI(this.add.text(GAME_WIDTH / 2 + 4, 138, "Project Outbreak", {
            fontSize: "86px",
            color: "#183014",
            fontStyle: "bold",
            align: "center"
        }).setOrigin(0.5), 703);

        const title = setFixedUI(this.add.text(GAME_WIDTH / 2, 132, "Project Outbreak", {
            fontSize: "86px",
            color: "#b9ff62",
            fontStyle: "bold",
            align: "center"
        }).setOrigin(0.5), 704);

        const subtitle = setFixedUI(this.add.text(GAME_WIDTH / 2, 212, "在感染區中生存・3D 風格 roguelite 射擊", {
            fontSize: "25px",
            color: "#cfd8dc",
            fontStyle: "bold",
            align: "center"
        }).setOrigin(0.5), 704);

        const accountLine = setFixedUI(this.add.text(GAME_WIDTH / 2, 250, `目前資料：${stats.name}｜金幣 ${stats.totalCoins}`, {
            fontSize: "19px",
            color: this.isAuthenticated ? "#90caf9" : "#ffcc80",
            align: "center"
        }).setOrigin(0.5), 704);

        const bookButton = this.createMenuButton(GAME_WIDTH / 2, 310, 500, 58, "BOOK / 設定", 0x101a17, () => {
            this.audio?.sfx("button");
            this.showBookPanel();
        });
        bookButton[0].setStrokeStyle(3, 0x9e9e9e, 0.35);
        bookButton[1].setFontSize(23);

        const startButton = this.createMenuButton(GAME_WIDTH / 2, 398, 540, 84, "▶  遊戲開始", 0x76c943, () => {
            this.audio?.sfx("button");
            this.ensureGuestProfile();
            this.audio?.playMusic();
            this.startGameFromMenu();
        });
        startButton[0].setStrokeStyle(4, 0xb2ff59, 0.55);
        startButton[1].setFontSize(36);
        startButton[1].setColor("#102012");

        const shopButton = this.createMenuButton(GAME_WIDTH / 2, 510, 500, 68, "🛒  商店", 0x176f61, () => {
            this.audio?.sfx("button");
            this.showBookPanel();
            this.shopStatusText?.setText("這裡就是商店。可購買角色、武器、技能與永久升級。");
        });
        shopButton[0].setStrokeStyle(3, 0xffffff, 0.18);
        shopButton[1].setFontSize(30);

        const leaderboardButton = this.createMenuButton(GAME_WIDTH / 2, 604, 500, 68, "🏆  排行榜", 0x26322d, () => {
            this.audio?.sfx("button");
            this.showLeaderboardPanel();
        });
        leaderboardButton[0].setStrokeStyle(3, 0xffffff, 0.18);
        leaderboardButton[1].setFontSize(30);

        const codexButton = this.createMenuButton(GAME_WIDTH / 2, 698, 500, 68, "🧟  怪物圖鑑", 0x332a24, () => {
            this.audio?.sfx("button");
            this.showMonsterCodexPanel();
        });
        codexButton[0].setStrokeStyle(3, 0xffffff, 0.18);
        codexButton[1].setFontSize(30);

        const smallLogin = this.createMenuButton(GAME_WIDTH / 2 - 250, 782, 150, 40, "登入", 0x1565c0, () => {
            this.audio?.sfx("button");
            this.showBookPanel();
            this.loginProfile();
        });
        smallLogin[1].setFontSize(18);

        const smallRegister = this.createMenuButton(GAME_WIDTH / 2 - 84, 782, 150, 40, "註冊", 0x6a1b9a, () => {
            this.audio?.sfx("button");
            this.showBookPanel();
            this.registerProfile();
        });
        smallRegister[1].setFontSize(18);

        const smallMusic = this.createMenuButton(GAME_WIDTH / 2 + 84, 782, 150, 40, `音樂:${this.musicEnabled ? "開" : "關"}`, 0x546e7a, () => {
            this.audio?.sfx("button");
            this.toggleMusicFromMenu();
            this.showStartShopScreen();
        });
        smallMusic[1].setFontSize(18);

        const smallSfx = this.createMenuButton(GAME_WIDTH / 2 + 250, 782, 150, 40, `音效:${this.sfxEnabled ? "開" : "關"}`, 0x546e7a, () => {
            this.audio?.sfx("button");
            this.toggleSfxFromMenu();
            this.showStartShopScreen();
        });
        smallSfx[1].setFontSize(18);

        const statsPanel = setFixedUI(this.add.rectangle(GAME_WIDTH / 2, 884, 640, 104, 0x000000, 0.28), 702);
        statsPanel.setStrokeStyle(2, 0xffffff, 0.08);

        const stat1 = setFixedUI(this.add.text(GAME_WIDTH / 2 - 215, 864, `${stats.bestLevel || 1}`, {
            fontSize: "38px",
            color: "#b9ff62",
            fontStyle: "bold",
            align: "center"
        }).setOrigin(0.5), 704);
        const stat1Label = setFixedUI(this.add.text(GAME_WIDTH / 2 - 215, 902, `${stats.name} 等級`, {
            fontSize: "15px",
            color: "#cfd8dc",
            align: "center"
        }).setOrigin(0.5), 704);

        const stat2 = setFixedUI(this.add.text(GAME_WIDTH / 2, 864, this.formatSurvivalTime(stats.bestSurvival || 0), {
            fontSize: "34px",
            color: "#b9ff62",
            fontStyle: "bold",
            align: "center"
        }).setOrigin(0.5), 704);
        const stat2Label = setFixedUI(this.add.text(GAME_WIDTH / 2, 902, "此帳號最高生存", {
            fontSize: "15px",
            color: "#cfd8dc",
            align: "center"
        }).setOrigin(0.5), 704);

        const stat3 = setFixedUI(this.add.text(GAME_WIDTH / 2 + 215, 864, `${stats.bestKills || 0}`, {
            fontSize: "38px",
            color: "#b9ff62",
            fontStyle: "bold",
            align: "center"
        }).setOrigin(0.5), 704);
        const stat3Label = setFixedUI(this.add.text(GAME_WIDTH / 2 + 215, 902, "此帳號最高擊殺", {
            fontSize: "15px",
            color: "#cfd8dc",
            align: "center"
        }).setOrigin(0.5), 704);

        this.shopStatusText = setFixedUI(this.add.text(GAME_WIDTH / 2, 954, "提示：商店在主畫面中間，也可從 BOOK 進入。未登入會使用 Guest。", {
            fontSize: "18px",
            color: "#d8e3e7",
            align: "center",
            wordWrap: { width: 880 }
        }).setOrigin(0.5), 704);

        overlay.push(
            shade, centerPanel,
            titleShadow, title, subtitle, accountLine,
            ...bookButton, ...startButton, ...shopButton, ...leaderboardButton, ...codexButton,
            ...smallLogin, ...smallRegister, ...smallMusic, ...smallSfx,
            statsPanel, stat1, stat1Label, stat2, stat2Label, stat3, stat3Label,
            this.shopStatusText
        );

        this.menuObjects = overlay;
        this.shopRows = [];
    }

    showMonsterCodexPanel() {
        this.clearFloatingPanel();

        const objects = [];
        const shade = setFixedUI(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.55), 760);
        const panel = setFixedUI(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 900, 650, 0x102028, 0.98), 761);
        panel.setStrokeStyle(4, 0x8bc34a, 0.55);

        const title = setFixedUI(this.add.text(GAME_WIDTH / 2, 245, "🧟 怪物圖鑑", {
            fontSize: "44px",
            color: "#ffffff",
            fontStyle: "bold"
        }).setOrigin(0.5), 762);

        const body = setFixedUI(this.add.text(GAME_WIDTH / 2 - 380, 315,
            "普通殭屍：基礎近戰敵人，數量最多。\n\n" +
            "快速殭屍：速度快，會逼你走位。\n\n" +
            "坦克殭屍：生命高、傷害高，適合用砲臺或技能處理。\n\n" +
            "酸液遠程怪：會從遠處發射酸液彈，要閃避或優先擊殺。\n\n" +
            "精英怪：金色外框，能力更強，掉落更好。\n\n" +
            "Boss：出現時場景會變色，擊殺後有大量獎勵。",
            {
                fontSize: "24px",
                color: "#d8e3e7",
                lineSpacing: 10,
                wordWrap: { width: 760 }
            }
        ), 762);

        const close = this.createMenuButton(GAME_WIDTH / 2, 770, 260, 58, "關閉", 0x2e7d32, () => {
            this.audio?.sfx("button");
            this.clearFloatingPanel();
        });

        objects.push(shade, panel, title, body, ...close);
        this.floatingPanelObjects = objects;
    }

    showLeaderboardPanel() {
        this.clearFloatingPanel();

        const objects = [];
        const shade = setFixedUI(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.55), 760);
        const panel = setFixedUI(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 820, 620, 0x102028, 0.98), 761);
        panel.setStrokeStyle(4, 0xffd54f, 0.55);

        const title = setFixedUI(this.add.text(GAME_WIDTH / 2, 260, "🏆 排行榜", {
            fontSize: "44px",
            color: "#ffffff",
            fontStyle: "bold"
        }).setOrigin(0.5), 762);

        const entries = getLeaderboardEntries(8);
        const text = entries.length
            ? entries.map((entry, index) => `${index + 1}. ${shortenText(entry.name, 12)}　生存 ${this.formatSurvivalTime(entry.bestSurvival)}　擊殺 ${entry.bestKills}　Lv.${entry.bestLevel}`).join("\n")
            : "目前沒有排行榜紀錄。\n開始遊戲並死亡結算後，就會出現在這裡。";

        const body = setFixedUI(this.add.text(GAME_WIDTH / 2, 335, text, {
            fontSize: "25px",
            color: "#fffde7",
            lineSpacing: 12,
            align: "center",
            wordWrap: { width: 720 }
        }).setOrigin(0.5, 0), 762);

        const close = this.createMenuButton(GAME_WIDTH / 2, 770, 260, 58, "關閉", 0x2e7d32, () => {
            this.audio?.sfx("button");
            this.clearFloatingPanel();
        });

        objects.push(shade, panel, title, body, ...close);
        this.floatingPanelObjects = objects;
    }

    showBookPanel() {
        this.clearFloatingPanel();

        if (this.shopPage === undefined || this.shopPage === null) {
            this.shopPage = 0;
        }

        const objects = [];
        const previousButtonDepth = this.menuButtonDepth;
        const previousShopDepth = this.shopRowDepth;
        this.menuButtonDepth = 776;
        this.shopRowDepth = 768;

        const shade = setFixedUI(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.68), 760);
        const panel = setFixedUI(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 1380, 850, 0x102028, 0.99), 761);
        panel.setStrokeStyle(4, 0x4fc3f7, 0.58);

        const title = setFixedUI(this.add.text(GAME_WIDTH / 2, 155, "商店｜帳號・設定", {
            fontSize: "42px",
            color: "#ffffff",
            fontStyle: "bold"
        }).setOrigin(0.5), 762);

        this.menuNameText = setFixedUI(this.add.text(300, 215, "帳號：尚未登入", {
            fontSize: "22px",
            color: "#ffffff"
        }), 762);
        this.menuCoinText = setFixedUI(this.add.text(300, 248, "總金幣：0", {
            fontSize: "21px",
            color: "#ffd54f"
        }), 762);
        this.menuRecordText = setFixedUI(this.add.text(300, 280, "最高：生存 00:00｜擊殺 0", {
            fontSize: "19px",
            color: "#b0bec5"
        }), 762);

        const login = this.createMenuButton(1090, 222, 150, 42, "登入", 0x1565c0, () => {
            this.audio?.sfx("button");
            this.loginProfile();
        });
        const register = this.createMenuButton(1260, 222, 150, 42, "註冊", 0x6a1b9a, () => {
            this.audio?.sfx("button");
            this.registerProfile();
        });
        const autoBtn = this.createMenuButton(1090, 278, 150, 38, "自動：關", 0x00838f, () => {
            this.audio?.sfx("button");
            this.toggleAutoFireFromMenu();
        });
        this.autoFireButton = autoBtn[0];
        this.autoFireButtonText = autoBtn[1];
        this.autoFireButtonText.setFontSize(18);

        const musicBtn = this.createMenuButton(1260, 278, 150, 38, "音樂：開", 0x546e7a, () => {
            this.audio?.sfx("button");
            this.toggleMusicFromMenu();
        });
        this.musicButton = musicBtn[0];
        this.musicButtonText = musicBtn[1];
        this.musicButtonText.setFontSize(18);

        const sfxBtn = this.createMenuButton(1260, 328, 150, 38, "音效：開", 0x546e7a, () => {
            this.audio?.sfx("button");
            this.toggleSfxFromMenu();
        });
        this.sfxButton = sfxBtn[0];
        this.sfxButtonText = sfxBtn[1];
        this.sfxButtonText.setFontSize(18);

        const difficultyTitle = setFixedUI(this.add.text(300, 338, "難度", {
            fontSize: "22px",
            color: "#ffffff",
            fontStyle: "bold"
        }), 762);

        const difficultyButtons = [
            ["easy", 415, "簡單", 0x43a047],
            ["normal", 535, "普通", 0x0288d1],
            ["hard", 655, "困難", 0xf9a825],
            ["nightmare", 775, "惡夢", 0xc62828]
        ];

        objects.push(shade, panel, title, this.menuNameText, this.menuCoinText, this.menuRecordText, ...login, ...register, ...autoBtn, ...musicBtn, ...sfxBtn, difficultyTitle);

        for (const [id, x, label, color] of difficultyButtons) {
            const btn = this.createMenuButton(x, 368, 104, 34, label, color, () => {
                this.audio?.sfx("button");
                this.selectedDifficultyId = id;
                this.profileData.selectedDifficultyId = id;
                if (this.isAuthenticated) this.saveData();
                this.shopStatusText?.setText(`已選擇難度：${DIFFICULTY_LIBRARY[id].name}`);
                this.refreshShopMenu();
            });
            btn[1].setFontSize(16);
            objects.push(...btn);
        }

        const shopItems = this.getShopItems();
        const pageSize = 8;
        const totalPages = Math.max(1, Math.ceil(shopItems.length / pageSize));
        this.shopPage = Phaser.Math.Clamp(this.shopPage || 0, 0, totalPages - 1);

        const shopTitle = setFixedUI(this.add.text(GAME_WIDTH / 2, 430, `商店　第 ${this.shopPage + 1} / ${totalPages} 頁`, {
            fontSize: "32px",
            color: "#ffffff",
            fontStyle: "bold"
        }).setOrigin(0.5), 762);
        objects.push(shopTitle);

        const prevPage = this.createMenuButton(570, 430, 120, 38, "上一頁", 0x455a64, () => {
            this.audio?.sfx("button");
            this.shopPage = Math.max(0, (this.shopPage || 0) - 1);
            this.showBookPanel();
        });
        const nextPage = this.createMenuButton(1350, 430, 120, 38, "下一頁", 0x455a64, () => {
            this.audio?.sfx("button");
            this.shopPage = Math.min(totalPages - 1, (this.shopPage || 0) + 1);
            this.showBookPanel();
        });
        prevPage[1].setFontSize(16);
        nextPage[1].setFontSize(16);
        objects.push(...prevPage, ...nextPage);

        const visibleItems = shopItems.slice(this.shopPage * pageSize, this.shopPage * pageSize + pageSize);
        const startX = 330;
        const startY = 505;
        const rowGap = 86;
        const colGap = 640;

        this.shopRows = [];
        for (let i = 0; i < visibleItems.length; i++) {
            const item = visibleItems[i];
            const col = i % 2;
            const rowIndex = Math.floor(i / 2);
            const x = startX + col * colGap;
            const y = startY + rowIndex * rowGap;
            const row = this.createShopRow(item, x, y);
            this.shopRows.push(row);
            objects.push(...row.objects);
        }

        this.shopStatusText = setFixedUI(this.add.text(GAME_WIDTH / 2, 855, "商品現在會分頁顯示，每一頁 8 個。可購買角色、武器、技能與永久升級。", {
            fontSize: "19px",
            color: "#90caf9",
            align: "center",
            wordWrap: { width: 1050 }
        }).setOrigin(0.5), 762);
        objects.push(this.shopStatusText);

        const close = this.createMenuButton(GAME_WIDTH / 2, 908, 220, 48, "關閉", 0x2e7d32, () => {
            this.audio?.sfx("button");
            this.clearFloatingPanel();
            this.showStartShopScreen();
        });
        objects.push(...close);

        this.floatingPanelObjects = objects;
        this.refreshShopMenu();

        this.menuButtonDepth = previousButtonDepth;
        this.shopRowDepth = previousShopDepth;
    }

    toggleMusicFromMenu() {
        this.musicEnabled = !this.musicEnabled;
        this.profileData.musicEnabled = this.musicEnabled;
        if (this.audio) {
            this.audio.setMusicEnabled(this.musicEnabled);
        }
        if (this.isAuthenticated) {
            this.saveData();
        }
        this.shopStatusText?.setText(`放鬆音樂：${this.musicEnabled ? "開啟" : "關閉"}`);
        this.refreshShopMenu();
    }

    toggleSfxFromMenu() {
        this.sfxEnabled = !this.sfxEnabled;
        this.profileData.sfxEnabled = this.sfxEnabled;
        if (this.audio) {
            this.audio.setSfxEnabled(this.sfxEnabled);
        }
        if (this.isAuthenticated) {
            this.saveData();
        }
        this.shopStatusText?.setText(`音效：${this.sfxEnabled ? "開啟" : "關閉"}`);
        this.refreshShopMenu();
    }

    refreshLeaderboardMenu() {
        if (!this.leaderboardText) return;

        const entries = getLeaderboardEntries(6);

        if (entries.length === 0) {
            this.leaderboardText.setText("目前還沒有排行榜紀錄。\n登入帳號並完成一局後，成績會出現在這裡。");
            return;
        }

        const lines = entries.map((entry, index) => {
            const rank = index + 1;
            return `${rank}. ${shortenText(entry.name, 10)}｜生存 ${this.formatSurvivalTime(entry.bestSurvival)}｜擊殺 ${entry.bestKills}`;
        });

        this.leaderboardText.setText(lines.join("\n"));
    }

    toggleAutoFireFromMenu() {
        this.autoFireEnabled = !this.autoFireEnabled;
        this.profileData.autoFireEnabled = this.autoFireEnabled;

        if (this.isAuthenticated) {
            this.saveData();
        }

        this.shopStatusText?.setText(`自動射擊已${this.autoFireEnabled ? "開啟" : "關閉"}。遊戲中也可按 F 切換。`);
        this.refreshShopMenu();
    }

    createMenuButton(x, y, width, height, label, color, callback) {
        const depth = this.menuButtonDepth || 704;
        const button = setFixedUI(this.add.rectangle(x, y, width, height, color, 1), depth);
        button.setStrokeStyle(3, 0xffffff, 0.45);
        button.setInteractive({ useHandCursor: true });

        const text = setFixedUI(this.add.text(x, y, label, {
            fontSize: "27px",
            color: "#ffffff",
            fontStyle: "bold"
        }).setOrigin(0.5), depth + 1);
        text.setInteractive({ useHandCursor: true });

        button.on("pointerover", () => button.setScale(1.03));
        button.on("pointerout", () => { button.setScale(1); button.setFillStyle(color, 1); });
        button.on("pointerdown", callback);
        text.on("pointerdown", callback);

        return [button, text];
    }

    createShopRow(item, x, y) {
        const depth = this.shopRowDepth || 703;

        const bg = setFixedUI(this.add.rectangle(x + 260, y, 540, 70, 0x1b2d35, 0.98), depth);
        bg.setStrokeStyle(2, item.color, 0.58);

        const name = setFixedUI(this.add.text(x + 18, y - 27, "", {
            fontSize: "19px",
            color: "#ffffff",
            fontStyle: "bold"
        }), depth + 1);
        name.setWordWrapWidth(175);

        const desc = setFixedUI(this.add.text(x + 18, y + 2, item.description, {
            fontSize: "14px",
            color: "#cfd8dc"
        }), depth + 1);
        desc.setWordWrapWidth(305);

        const cost = setFixedUI(this.add.text(x + 350, y - 24, "", {
            fontSize: "15px",
            color: "#ffd54f",
            fontStyle: "bold"
        }), depth + 1);
        cost.setWordWrapWidth(120);

        const buyObjects = this.createMenuButton(x + 465, y + 16, 112, 34, "購買", item.color, () => {
            this.audio?.sfx("button");
            this.buyShopItem(item.id);
        });
        buyObjects[1].setFontSize(16);

        return {
            item,
            name,
            desc,
            cost,
            button: buyObjects[0],
            buttonText: buyObjects[1],
            objects: [bg, name, desc, cost, ...buyObjects]
        };
    }

    clearMenuObjects() {
        for (const obj of this.menuObjects) {
            if (obj && obj.destroy) {
                obj.destroy();
            }
        }
        this.menuObjects = [];
        this.shopRows = [];
    }

    loginProfile() {
        const typedName = window.prompt("請輸入帳號名稱：", this.profileName || "");
        const name = sanitizeProfileName(typedName);

        if (!name) {
            this.shopStatusText?.setText("帳號不可空白。請重新登入。");
            return;
        }

        const existingRaw = readProfileRaw(name);
        if (!existingRaw) {
            this.shopStatusText?.setText(`找不到帳號「${name}」。請先註冊。`);
            return;
        }

        const existing = normalizeProfileData(existingRaw);
        const password = window.prompt("請輸入登入密碼：", "");

        if (password === null) {
            this.shopStatusText?.setText("已取消登入。");
            return;
        }

        if (String(password).length < 4) {
            this.shopStatusText?.setText("登入密碼至少需要 4 個字元。");
            return;
        }

        const expectedHash = existing.passwordHash || "";
        const actualHash = hashPassword(name, password);

        if (!expectedHash) {
            const migrate = window.confirm("這是舊版無密碼存檔。是否把剛剛輸入的密碼設定為此帳號的登入密碼？");

            if (!migrate) {
                this.shopStatusText?.setText("此帳號尚未設定密碼，登入取消。");
                return;
            }

            existing.passwordHash = actualHash;
            existing.createdAt = existing.createdAt || new Date().toISOString();
            writeProfileRaw(name, existing);
        } else if (expectedHash !== actualHash) {
            this.shopStatusText?.setText("密碼錯誤，無法登入這個帳號。");
            return;
        }

        this.profileName = name;
        this.profileData = normalizeProfileData(existing);
        this.totalCoins = Number(this.profileData.totalCoins) || 0;
        this.bestLevel = Number(this.profileData.bestLevel) || 1;
        this.bestKills = Number(this.profileData.bestKills) || 0;
        this.bestSurvival = Number(this.profileData.bestSurvival) || 0;
        this.musicEnabled = this.profileData.musicEnabled !== false;
        this.sfxEnabled = this.profileData.sfxEnabled !== false;
        if (this.audio) {
            this.audio.setMusicEnabled(this.musicEnabled);
            this.audio.setSfxEnabled(this.sfxEnabled);
        }
        this.isAuthenticated = true;

        this.shopStatusText?.setText(`登入成功：${this.profileName}`);
        this.refreshShopMenu();
    }

    registerProfile() {
        const typedName = window.prompt("請設定新帳號名稱：", "");
        const name = sanitizeProfileName(typedName);

        if (!name) {
            this.shopStatusText?.setText("帳號不可空白，註冊取消。");
            return;
        }

        if (readProfileRaw(name)) {
            this.shopStatusText?.setText(`帳號「${name}」已存在，請改用登入。`);
            return;
        }

        const password = window.prompt("請設定密碼（至少 4 個字元）：", "");
        if (password === null) {
            this.shopStatusText?.setText("已取消註冊。");
            return;
        }

        if (String(password).length < 4) {
            this.shopStatusText?.setText("密碼至少需要 4 個字元，註冊取消。");
            return;
        }

        const confirmPassword = window.prompt("請再次輸入密碼確認：", "");
        if (confirmPassword === null) {
            this.shopStatusText?.setText("已取消註冊。");
            return;
        }

        if (confirmPassword !== password) {
            this.shopStatusText?.setText("兩次密碼不一樣，註冊取消。");
            return;
        }

        this.profileName = name;
        this.profileData = getDefaultProfileData();
        this.profileData.passwordHash = hashPassword(name, password);
        this.profileData.createdAt = new Date().toISOString();
        this.totalCoins = 0;
        this.bestLevel = 1;
        this.bestKills = 0;
        this.bestSurvival = 0;
        this.musicEnabled = true;
        this.sfxEnabled = true;
        this.profileData.musicEnabled = true;
        this.profileData.sfxEnabled = true;
        this.isAuthenticated = true;
        this.saveData();

        this.shopStatusText?.setText(`註冊成功並已登入：${this.profileName}`);
        this.refreshShopMenu();
    }

    getShopItems() {
        return [
            {
                id: "startCompanions",
                type: "upgrade",
                label: "初始隊友",
                description: "每級開局多一名隊友",
                max: 3,
                color: 0x42a5f5,
                cost: (level) => 120 + level * 180
            },
            {
                id: "damageLevel",
                type: "upgrade",
                label: "永久火力",
                description: "主武器每級傷害 +3",
                max: 12,
                color: 0xff7043,
                cost: (level) => 70 + level * 75
            },
            {
                id: "healthLevel",
                type: "upgrade",
                label: "生命訓練",
                description: "開局最大生命每級 +15",
                max: 10,
                color: 0xef5350,
                cost: (level) => 80 + level * 80
            },
            {
                id: "speedLevel",
                type: "upgrade",
                label: "移動訓練",
                description: "開局速度每級 +20",
                max: 8,
                color: 0x66bb6a,
                cost: (level) => 75 + level * 85
            },
            {
                id: "magnetLevel",
                type: "upgrade",
                label: "磁力裝置",
                description: "吸取範圍每級 +50",
                max: 8,
                color: 0x4fc3f7,
                cost: (level) => 65 + level * 75
            },
            {
                id: "companionPowerLevel",
                type: "upgrade",
                label: "隊友晶片",
                description: "隊友永久強化",
                max: 10,
                color: 0x7e57c2,
                cost: (level) => 100 + level * 110
            },
            {
                id: "coinLevel",
                type: "upgrade",
                label: "金幣學",
                description: "怪物掉落金幣 +10%",
                max: 10,
                color: 0xffd54f,
                cost: (level) => 90 + level * 95
            },
            {
                id: "xpLevel",
                type: "upgrade",
                label: "戰場學習",
                description: "獲得經驗 +8%",
                max: 10,
                color: 0x4fc3f7,
                cost: (level) => 85 + level * 90
            },
            {
                id: "armorLevel",
                type: "upgrade",
                label: "防彈護甲",
                description: "受到傷害每級 -4%",
                max: 8,
                color: 0xb0bec5,
                cost: (level) => 100 + level * 110
            },
            {
                id: "regenLevel",
                type: "upgrade",
                label: "再生血清",
                description: "每秒緩慢回血",
                max: 6,
                color: 0x81c784,
                cost: (level) => 120 + level * 130
            },
            {
                id: "turretDiscountLevel",
                type: "upgrade",
                label: "工程合約",
                description: "砲臺部署費用 -6%",
                max: 8,
                color: 0x26c6da,
                cost: (level) => 110 + level * 105
            },
            {
                id: "startingPointsLevel",
                type: "upgrade",
                label: "戰術資金",
                description: "開局點數每級 +25",
                max: 8,
                color: 0xffb74d,
                cost: (level) => 95 + level * 100
            },
            {
                id: "grenadeLevel",
                type: "upgrade",
                label: "爆破訓練",
                description: "手榴彈傷害提升、冷卻降低",
                max: 8,
                color: 0xff7043,
                cost: (level) => 130 + level * 125
            },
            {
                id: "medkitLevel",
                type: "upgrade",
                label: "醫療背包",
                description: "急救包回復量提升、冷卻降低",
                max: 8,
                color: 0xef5350,
                cost: (level) => 120 + level * 120
            },
            {
                id: "empLevel",
                type: "upgrade",
                label: "電磁模組",
                description: "EMP 範圍與傷害提升",
                max: 8,
                color: 0x7e57c2,
                cost: (level) => 140 + level * 130
            },
            {
                id: "supplyLevel",
                type: "upgrade",
                label: "補給情報",
                description: "補給箱掉落率提高",
                max: 8,
                color: 0xffb74d,
                cost: (level) => 110 + level * 115
            },
            {
                id: "radarLevel",
                type: "upgrade",
                label: "雷達升級",
                description: "小地圖雷達範圍提升",
                max: 6,
                color: 0x26c6da,
                cost: (level) => 100 + level * 125
            },
            {
                id: "char_scout",
                type: "character",
                refId: "scout",
                label: "角色：斥候",
                description: CHARACTER_LIBRARY.scout.desc,
                max: 1,
                color: CHARACTER_LIBRARY.scout.color,
                cost: () => CHARACTER_LIBRARY.scout.cost
            },
            {
                id: "char_heavy",
                type: "character",
                refId: "heavy",
                label: "角色：重裝兵",
                description: CHARACTER_LIBRARY.heavy.desc,
                max: 1,
                color: CHARACTER_LIBRARY.heavy.color,
                cost: () => CHARACTER_LIBRARY.heavy.cost
            },
            {
                id: "char_engineer",
                type: "character",
                refId: "engineer",
                label: "角色：工程師",
                description: CHARACTER_LIBRARY.engineer.desc,
                max: 1,
                color: CHARACTER_LIBRARY.engineer.color,
                cost: () => CHARACTER_LIBRARY.engineer.cost
            },
            {
                id: "weapon_smg",
                type: "weapon",
                refId: "smg",
                label: "武器：衝鋒槍",
                description: WEAPON_LIBRARY.smg.desc,
                max: 1,
                color: 0xa5d6a7,
                cost: () => WEAPON_LIBRARY.smg.cost
            },
            {
                id: "weapon_shotgun",
                type: "weapon",
                refId: "shotgun",
                label: "武器：霰彈槍",
                description: WEAPON_LIBRARY.shotgun.desc,
                max: 1,
                color: 0xffab91,
                cost: () => WEAPON_LIBRARY.shotgun.cost
            },
            {
                id: "weapon_sniper",
                type: "weapon",
                refId: "sniper",
                label: "武器：狙擊槍",
                description: WEAPON_LIBRARY.sniper.desc,
                max: 1,
                color: 0xce93d8,
                cost: () => WEAPON_LIBRARY.sniper.cost
            }
        ];
    }

    refreshShopMenu() {
        if (this.menuNameText) {
            this.menuNameText.setText(`帳號：${this.isAuthenticated ? shortenText(this.profileName, 18) : "尚未登入"}`);
        }
        if (this.menuCoinText) {
            this.menuCoinText.setText(`總金幣：${this.totalCoins}`);
        }
        if (this.menuRecordText) {
            this.menuRecordText.setText(`最高：生存 ${this.formatSurvivalTime(this.bestSurvival || 0)}｜擊殺 ${this.bestKills}`);
        }
        if (this.menuLoadoutText) {
            const character = CHARACTER_LIBRARY[this.selectedCharacterId] || CHARACTER_LIBRARY.rookie;
            const weapon = WEAPON_LIBRARY[this.selectedWeaponId] || WEAPON_LIBRARY.rifle;
            const difficulty = DIFFICULTY_LIBRARY[this.selectedDifficultyId] || DIFFICULTY_LIBRARY.normal;
            this.menuLoadoutText.setText(`角色：${character.name}｜武器：${weapon.name}｜難度：${difficulty.name}｜自動射擊：${this.autoFireEnabled ? "開" : "關"}`);
        }

        if (this.autoFireButtonText) {
            this.autoFireButtonText.setText(`自動：${this.autoFireEnabled ? "開" : "關"}`);
        }
        if (this.autoFireButton) {
            this.autoFireButton.setFillStyle(this.autoFireEnabled ? 0x00acc1 : 0x455a64, 1);
        }

        if (this.musicButtonText) {
            this.musicButtonText.setText(`音樂：${this.musicEnabled ? "開" : "關"}`);
        }
        if (this.musicButton) {
            this.musicButton.setFillStyle(this.musicEnabled ? 0x00897b : 0x455a64, 1);
        }

        if (this.sfxButtonText) {
            this.sfxButtonText.setText(`音效：${this.sfxEnabled ? "開" : "關"}`);
        }
        if (this.sfxButton) {
            this.sfxButton.setFillStyle(this.sfxEnabled ? 0x7e57c2 : 0x455a64, 1);
        }

        this.refreshLeaderboardMenu();

        const upgrades = this.profileData.upgrades || getDefaultProfileData().upgrades;
        const unlockedCharacters = this.profileData.unlockedCharacters || getDefaultProfileData().unlockedCharacters;
        const unlockedWeapons = this.profileData.unlockedWeapons || getDefaultProfileData().unlockedWeapons;
        const shopItems = this.getShopItems();

        for (const row of this.shopRows) {
            const item = shopItems.find((entry) => entry.id === row.item.id);
            if (!item) continue;

            if (item.type === "character") {
                const unlocked = !!unlockedCharacters[item.refId];
                const selected = this.selectedCharacterId === item.refId;
                const cost = item.cost(0);
                row.name.setText(`${item.label}${selected ? "（使用中）" : ""}`);
                row.cost.setText(unlocked ? "已解鎖" : `花費 ${cost}`);
                row.button.setFillStyle(selected ? 0x455a64 : unlocked ? item.color : this.totalCoins >= cost ? item.color : 0x546e7a, 1);
                row.buttonText.setText(selected ? "使用中" : unlocked ? "使用" : "購買");
                continue;
            }

            if (item.type === "weapon") {
                const unlocked = !!unlockedWeapons[item.refId];
                const selected = this.selectedWeaponId === item.refId;
                const cost = item.cost(0);
                row.name.setText(`${item.label}${selected ? "（使用中）" : ""}`);
                row.cost.setText(unlocked ? "已解鎖" : `花費 ${cost}`);
                row.button.setFillStyle(selected ? 0x455a64 : unlocked ? item.color : this.totalCoins >= cost ? item.color : 0x546e7a, 1);
                row.buttonText.setText(selected ? "使用中" : unlocked ? "使用" : "購買");
                continue;
            }

            const level = Number(upgrades[item.id]) || 0;
            const maxed = level >= item.max;
            const cost = item.cost(level);
            const canBuy = this.isAuthenticated && this.profileName && !maxed && this.totalCoins >= cost;

            row.name.setText(`${item.label} Lv.${level}/${item.max}`);
            row.cost.setText(maxed ? "已滿級" : `花費 ${cost}`);
            row.button.setFillStyle(maxed ? 0x455a64 : canBuy ? item.color : 0x546e7a, 1);
            row.buttonText.setText(maxed ? "滿級" : "購買");
        }
    }

    buyShopItem(id) {
        if (!this.isAuthenticated || !this.profileName) {
            this.shopStatusText?.setText("請先登入並輸入正確密碼，才可以購買並保存升級。");
            return;
        }

        const item = this.getShopItems().find((entry) => entry.id === id);
        if (!item) return;

        if (item.type === "character") {
            const unlocked = !!this.profileData.unlockedCharacters[item.refId];
            const character = CHARACTER_LIBRARY[item.refId];

            if (!unlocked) {
                const cost = item.cost(0);
                if (this.totalCoins < cost) {
                    this.shopStatusText?.setText(`金幣不足：解鎖 ${character.name} 需要 ${cost} 金幣。`);
                    return;
                }
                this.totalCoins -= cost;
                this.profileData.unlockedCharacters[item.refId] = true;
            }

            this.selectedCharacterId = item.refId;
            this.profileData.selectedCharacterId = item.refId;
            this.profileData.totalCoins = this.totalCoins;
            this.saveData();
            this.shopStatusText?.setText(`已選擇角色：${character.name}`);
            this.refreshShopMenu();
            return;
        }

        if (item.type === "weapon") {
            const unlocked = !!this.profileData.unlockedWeapons[item.refId];
            const weapon = WEAPON_LIBRARY[item.refId];

            if (!unlocked) {
                const cost = item.cost(0);
                if (this.totalCoins < cost) {
                    this.shopStatusText?.setText(`金幣不足：解鎖 ${weapon.name} 需要 ${cost} 金幣。`);
                    return;
                }
                this.totalCoins -= cost;
                this.profileData.unlockedWeapons[item.refId] = true;
            }

            this.selectedWeaponId = item.refId;
            this.profileData.selectedWeaponId = item.refId;
            this.profileData.totalCoins = this.totalCoins;
            this.saveData();
            this.shopStatusText?.setText(`已選擇武器：${weapon.name}`);
            this.refreshShopMenu();
            return;
        }

        const upgrades = this.profileData.upgrades;
        const level = Number(upgrades[id]) || 0;

        if (level >= item.max) {
            this.shopStatusText?.setText(`${item.label} 已經滿級。`);
            return;
        }

        const cost = item.cost(level);
        if (this.totalCoins < cost) {
            this.shopStatusText?.setText(`金幣不足：${item.label} 需要 ${cost} 金幣。`);
            return;
        }

        this.totalCoins -= cost;
        upgrades[id] = level + 1;
        this.profileData.totalCoins = this.totalCoins;
        this.saveData();
        this.shopStatusText?.setText(`購買成功：${item.label} Lv.${level + 1}`);
        this.refreshShopMenu();
    }

    applyProfileUpgradesToRun() {
        const defaults = getDefaultProfileData();
        const upgrades = this.profileData.upgrades || defaults.upgrades;

        const character = CHARACTER_LIBRARY[this.selectedCharacterId] || CHARACTER_LIBRARY.rookie;
        const weapon = WEAPON_LIBRARY[this.selectedWeaponId] || WEAPON_LIBRARY.rifle;
        const difficulty = DIFFICULTY_LIBRARY[this.selectedDifficultyId] || DIFFICULTY_LIBRARY.normal;

        this.currentCharacter = character;
        this.currentWeapon = weapon;
        this.currentDifficulty = difficulty;

        this.weaponName = weapon.name;
        this.weaponDamage = weapon.damage;
        this.bulletSpeed = weapon.bulletSpeed;
        this.fireInterval = weapon.fireInterval;
        this.weaponPellets = weapon.pellets;
        this.weaponSpread = weapon.spread;
        this.weaponBulletColor = weapon.bulletColor;
        this.weaponBulletLifeTime = weapon.maxLifeTime;

        this.playerMaxHealth += character.bonuses.hp || 0;
        this.playerSpeed += character.bonuses.speed || 0;
        this.weaponDamage += character.bonuses.damage || 0;
        this.magnetRadius += character.bonuses.magnet || 0;
        this.fireInterval *= character.bonuses.fireRate || 1;
        this.characterTurretDamageMultiplier = character.bonuses.turretDamage || 1;
        this.turretCost = Math.floor(this.turretBaseCost * (character.bonuses.turretDiscount || 1));

        this.weaponDamage += (Number(upgrades.damageLevel) || 0) * 3;
        this.playerMaxHealth += (Number(upgrades.healthLevel) || 0) * 15;
        this.playerHealth = this.playerMaxHealth;
        this.playerSpeed += (Number(upgrades.speedLevel) || 0) * 20;
        this.magnetRadius += (Number(upgrades.magnetLevel) || 0) * 50;
        this.coinGainMultiplier += (Number(upgrades.coinLevel) || 0) * 0.1;
        this.xpGainMultiplier += (Number(upgrades.xpLevel) || 0) * 0.08;
        this.damageReduction = Phaser.Math.Clamp((Number(upgrades.armorLevel) || 0) * 0.04, 0, 0.55);
        this.regenRate = (Number(upgrades.regenLevel) || 0) * 0.45;
        this.sessionPoints += (Number(upgrades.startingPointsLevel) || 0) * 25;

        const grenadeLevel = Number(upgrades.grenadeLevel) || 0;
        this.grenadeDamage += grenadeLevel * 28;
        this.grenadeRadius += grenadeLevel * 10;
        this.grenadeCooldownMax = Math.max(4.2, this.grenadeCooldownMax - grenadeLevel * 0.42);

        const medkitLevel = Number(upgrades.medkitLevel) || 0;
        this.medkitHeal += medkitLevel * 12;
        this.medkitCooldownMax = Math.max(7.0, this.medkitCooldownMax - medkitLevel * 0.75);

        const empLevel = Number(upgrades.empLevel) || 0;
        this.empDamage += empLevel * 16;
        this.empRadius += empLevel * 18;
        this.empCooldownMax = Math.max(7.0, this.empCooldownMax - empLevel * 0.52);

        this.supplyDropChance += (Number(upgrades.supplyLevel) || 0) * 0.015;
        this.radarRange += (Number(upgrades.radarLevel) || 0) * 180;

        const discountFromShop = 1 - (Number(upgrades.turretDiscountLevel) || 0) * 0.06;
        this.turretCost = Math.max(25, Math.floor(this.turretCost * Math.max(0.45, discountFromShop)));

        this.enemySpawnInterval *= difficulty.spawnRate;

        if (this.playerBody && this.playerBody.setFillStyle) {
            this.playerBody.setFillStyle(character.color, 1);
        }
        if (this.playerWeapon && this.playerWeapon.setFillStyle) {
            this.playerWeapon.setFillStyle(weapon.bulletColor || 0x78909c, 1);
        }
    }

    startGameFromMenu() {
        if (!this.isAuthenticated || !this.profileName) {
            this.ensureGuestProfile();
        }

        const unlockedCharacters = this.profileData.unlockedCharacters || getDefaultProfileData().unlockedCharacters;
        const unlockedWeapons = this.profileData.unlockedWeapons || getDefaultProfileData().unlockedWeapons;

        if (!unlockedCharacters[this.selectedCharacterId]) {
            this.selectedCharacterId = "rookie";
        }
        if (!unlockedWeapons[this.selectedWeaponId]) {
            this.selectedWeaponId = "rifle";
        }

        this.autoFireEnabled = !!this.profileData.autoFireEnabled;
        this.musicEnabled = this.profileData.musicEnabled !== false;
        this.sfxEnabled = this.profileData.sfxEnabled !== false;
        if (this.audio) {
            this.audio.setMusicEnabled(this.musicEnabled);
            this.audio.setSfxEnabled(this.sfxEnabled);
            if (this.musicEnabled) this.audio.playMusic();
        }

        this.applyProfileUpgradesToRun();
        this.createStartingCompanionsFromSave();
        this.clearFloatingPanel();
        this.clearMenuObjects();
        this.isInMenu = false;
        this.input.setDefaultCursor("none");
        this.shopStatusText = null;
        this.createUpgradeToast(`開始：${CHARACTER_LIBRARY[this.selectedCharacterId].name} / ${WEAPON_LIBRARY[this.selectedWeaponId].name} / ${DIFFICULTY_LIBRARY[this.selectedDifficultyId].name}`);
    }

    createStartingCompanionsFromSave() {
        const upgrades = this.profileData.upgrades || getDefaultProfileData().upgrades;
        const count = Number(upgrades.startCompanions) || 0;
        const power = Number(upgrades.companionPowerLevel) || 0;

        for (let i = 0; i < count; i++) {
            this.addOrUpgradeCompanion();
        }

    }

    createWorldBackground() {
        const g = this.add.graphics();
        g.fillStyle(0x274233, 1);
        g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

        // Dirt paths / clearings
        const pathColor = 0x39503b;
        g.fillStyle(pathColor, 0.8);
        for (let i = 0; i < 28; i++) {
            const x = Phaser.Math.Between(120, WORLD_WIDTH - 120);
            const y = Phaser.Math.Between(120, WORLD_HEIGHT - 120);
            const w = Phaser.Math.Between(140, 340);
            const h = Phaser.Math.Between(90, 240);
            g.fillRoundedRect(x, y, w, h, 34);
        }

        // 2.5D / pseudo-3D perspective lighting
        const centerGlow = this.add.graphics();
        centerGlow.fillGradientStyle(0x7fbf7f, 0x7fbf7f, 0x1a2f27, 0x1a2f27, 0.18, 0.18, 0.02, 0.02);
        centerGlow.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
        centerGlow.setDepth(-8);

        // Grid / road feeling
        g.lineStyle(1, 0x2e5645, 0.25);
        for (let x = 0; x <= WORLD_WIDTH; x += 100) {
            g.lineBetween(x, 0, x, WORLD_HEIGHT);
        }
        for (let y = 0; y <= WORLD_HEIGHT; y += 100) {
            g.lineBetween(0, y, WORLD_WIDTH, y);
        }

        // Grass patches
        for (let i = 0; i < 950; i++) {
            const x = Phaser.Math.Between(0, WORLD_WIDTH);
            const y = Phaser.Math.Between(0, WORLD_HEIGHT);
            const color = Phaser.Math.RND.pick([0x31553a, 0x345f3e, 0x2d4d34, 0x406947]);
            const radius = Phaser.Math.Between(4, 10);
            g.fillStyle(color, 0.5);
            g.fillCircle(x, y, radius);
        }

        // Trees and stones
        for (let i = 0; i < 150; i++) {
            const x = Phaser.Math.Between(40, WORLD_WIDTH - 40);
            const y = Phaser.Math.Between(40, WORLD_HEIGHT - 40);
            const trunk = this.add.rectangle(x, y + 6, 8, 14, 0x5d4037);
            trunk.setDepth(1);
            const leaf1 = this.add.circle(x, y - 6, 18, 0x4caf50, 0.95);
            const leaf2 = this.add.circle(x - 12, y + 3, 13, 0x66bb6a, 0.92);
            const leaf3 = this.add.circle(x + 11, y + 2, 12, 0x43a047, 0.92);
            leaf1.setDepth(2); leaf2.setDepth(2); leaf3.setDepth(2);
        }

        for (let i = 0; i < 110; i++) {
            const x = Phaser.Math.Between(40, WORLD_WIDTH - 40);
            const y = Phaser.Math.Between(40, WORLD_HEIGHT - 40);
            const rock = this.add.ellipse(x, y, Phaser.Math.Between(16, 28), Phaser.Math.Between(12, 22), 0x78909c, 0.6);
            rock.setAngle(Phaser.Math.Between(0, 180));
            rock.setDepth(2);
        }
    }

    createObstacles() {
        const obstacleData = [
            { x: 420, y: 520, width: 280, height: 110, color: 0x607d8b },
            { x: 840, y: 420, width: 150, height: 260, color: 0x455a64 },
            { x: 1220, y: 620, width: 360, height: 90, color: 0x546e7a },
            { x: 1640, y: 420, width: 180, height: 240, color: 0x37474f },
            { x: 2060, y: 720, width: 420, height: 100, color: 0x455a64 },
            { x: 2760, y: 620, width: 220, height: 230, color: 0x546e7a },
            { x: 3200, y: 430, width: 360, height: 110, color: 0x455a64 },
            { x: 3660, y: 720, width: 170, height: 310, color: 0x37474f },

            { x: 260, y: 1320, width: 360, height: 120, color: 0x546e7a },
            { x: 760, y: 1180, width: 160, height: 360, color: 0x455a64 },
            { x: 1160, y: 1360, width: 300, height: 130, color: 0x607d8b },
            { x: 1680, y: 1220, width: 160, height: 360, color: 0x37474f },
            { x: 2160, y: 1320, width: 380, height: 100, color: 0x546e7a },
            { x: 2700, y: 1260, width: 160, height: 300, color: 0x455a64 },
            { x: 3180, y: 1360, width: 420, height: 110, color: 0x607d8b },
            { x: 3660, y: 1440, width: 150, height: 260, color: 0x37474f },

            { x: 430, y: 2100, width: 220, height: 240, color: 0x455a64 },
            { x: 850, y: 2080, width: 410, height: 100, color: 0x607d8b },
            { x: 1440, y: 2260, width: 160, height: 330, color: 0x37474f },
            { x: 1980, y: 2060, width: 300, height: 120, color: 0x546e7a },
            { x: 2460, y: 2280, width: 420, height: 100, color: 0x455a64 },
            { x: 3040, y: 2100, width: 160, height: 330, color: 0x37474f },
            { x: 3480, y: 2260, width: 330, height: 120, color: 0x546e7a },

            { x: 280, y: 3040, width: 420, height: 110, color: 0x607d8b },
            { x: 900, y: 3240, width: 150, height: 300, color: 0x455a64 },
            { x: 1320, y: 3000, width: 340, height: 115, color: 0x546e7a },
            { x: 1880, y: 3260, width: 250, height: 160, color: 0x607d8b },
            { x: 2340, y: 3020, width: 160, height: 320, color: 0x37474f },
            { x: 2800, y: 3240, width: 410, height: 105, color: 0x455a64 },
            { x: 3440, y: 3040, width: 300, height: 160, color: 0x546e7a },

            { x: 600, y: 3720, width: 240, height: 110, color: 0x455a64 },
            { x: 1500, y: 3720, width: 360, height: 100, color: 0x607d8b },
            { x: 2500, y: 3660, width: 240, height: 140, color: 0x546e7a },
            { x: 3280, y: 3740, width: 420, height: 95, color: 0x455a64 }
        ];

        const extraObstacleData = [
            { x: 1040, y: 920, width: 90, height: 90, color: 0x795548 },
            { x: 1340, y: 980, width: 70, height: 130, color: 0x6d4c41 },
            { x: 1880, y: 930, width: 110, height: 80, color: 0x78909c },
            { x: 2360, y: 1010, width: 95, height: 95, color: 0x795548 },
            { x: 2920, y: 980, width: 75, height: 140, color: 0x6d4c41 },

            { x: 560, y: 1720, width: 85, height: 120, color: 0x78909c },
            { x: 1040, y: 1760, width: 130, height: 70, color: 0x795548 },
            { x: 1510, y: 1760, width: 82, height: 128, color: 0x6d4c41 },
            { x: 2040, y: 1700, width: 125, height: 82, color: 0x78909c },
            { x: 2580, y: 1740, width: 80, height: 140, color: 0x795548 },
            { x: 3140, y: 1770, width: 135, height: 74, color: 0x6d4c41 },

            { x: 640, y: 2620, width: 120, height: 78, color: 0x795548 },
            { x: 1160, y: 2680, width: 84, height: 135, color: 0x78909c },
            { x: 1740, y: 2660, width: 115, height: 84, color: 0x6d4c41 },
            { x: 2240, y: 2580, width: 92, height: 126, color: 0x795548 },
            { x: 2780, y: 2680, width: 140, height: 78, color: 0x78909c },
            { x: 3340, y: 2620, width: 88, height: 132, color: 0x6d4c41 },

            { x: 980, y: 3820, width: 110, height: 80, color: 0x795548 },
            { x: 2040, y: 3820, width: 90, height: 120, color: 0x78909c },
            { x: 3100, y: 3820, width: 125, height: 76, color: 0x6d4c41 }
        ];

        obstacleData.push(...extraObstacleData);

        for (const data of obstacleData) {
            const height3D = data.height3D || Phaser.Math.Between(18, 42);

            const shadow = this.add.rectangle(
                data.x + data.width / 2 + 16,
                data.y + data.height / 2 + 18,
                data.width,
                data.height,
                0x000000,
                0.24
            );
            shadow.setDepth(5);

            const side = this.add.polygon(
                data.x + data.width / 2,
                data.y + data.height,
                [
                    -data.width / 2, 0,
                    data.width / 2, 0,
                    data.width / 2 - 18, height3D,
                    -data.width / 2 - 18, height3D
                ],
                0x263238,
                0.9
            );
            side.setDepth(6);

            const rect = this.add.rectangle(
                data.x + data.width / 2,
                data.y + data.height / 2,
                data.width,
                data.height,
                data.color
            );
            rect.setStrokeStyle(4, 0xcfd8dc, 0.65);
            rect.setDepth(7);

            const topHighlight = this.add.rectangle(
                data.x + data.width / 2 - 8,
                data.y + 12,
                Math.max(20, data.width - 28),
                8,
                0xffffff,
                0.16
            );
            topHighlight.setDepth(8);

            const line1 = this.add.rectangle(data.x + data.width / 2, data.y + 24, Math.max(20, data.width - 24), 6, 0xffeb3b, 0.25);
            line1.setDepth(8);

            const warningA = this.add.rectangle(data.x + 24, data.y + data.height - 18, 28, 6, 0xffca28, 0.75);
            warningA.setAngle(-18);
            warningA.setDepth(8);
            const warningB = this.add.rectangle(data.x + 58, data.y + data.height - 18, 28, 6, 0xffca28, 0.55);
            warningB.setAngle(-18);
            warningB.setDepth(8);

            this.obstacles.push({
                object: rect,
                shadow,
                side,
                topHighlight,
                line1,
                warningA,
                warningB,
                bounds: {
                    x: data.x,
                    y: data.y,
                    width: data.width,
                    height: data.height + height3D
                }
            });
        }
    }

    createPlayer() {
        this.player = this.add.container(this.playerStartX, this.playerStartY);

        this.playerShadow = this.add.ellipse(0, 24, 66, 26, 0x000000, 0.28);

        this.playerFeetLeft = this.add.ellipse(-12, 20, 14, 28, 0x263238, 1);
        this.playerFeetRight = this.add.ellipse(12, 20, 14, 28, 0x263238, 1);

        const backpack = this.add.rectangle(-19, 5, 17, 26, 0x1b5e20, 1);
        backpack.setStrokeStyle(2, 0x81c784, 0.75);

        const characterColor = (CHARACTER_LIBRARY[this.selectedCharacterId] || CHARACTER_LIBRARY.rookie).color;
        this.playerBody = this.add.ellipse(0, 6, 45, 56, characterColor, 1);
        this.playerBody.setStrokeStyle(3, 0xc8e6c9);

        const armorPlate = this.add.rectangle(8, 3, 26, 32, 0x66bb6a, 0.95);
        armorPlate.setStrokeStyle(2, 0xe8f5e9, 0.65);

        this.playerArmLeft = this.add.ellipse(9, -1, 13, 34, 0xffd7b5, 1);
        this.playerArmLeft.setAngle(82);
        this.playerArmRight = this.add.ellipse(18, 12, 13, 34, 0xffd7b5, 1);
        this.playerArmRight.setAngle(82);

        this.playerHead = this.add.circle(1, -25, 18, 0xffd7b5, 1);
        this.playerHead.setStrokeStyle(2, 0xffffff, 0.42);

        this.playerHair = this.add.arc(-4, -32, 17, 190, 350, false, 0x3e2723, 1);
        this.playerHair.setStrokeStyle(5, 0x3e2723);

        this.playerFace = this.add.container(0, -25);
        const eyeL = this.add.circle(6, -4, 2.5, 0x263238, 1);
        const eyeR = this.add.circle(14, -2, 2.2, 0x263238, 1);
        const cheek = this.add.circle(9, 5, 2.3, 0xef9a9a, 0.55);
        this.playerFace.add([eyeL, eyeR, cheek]);

        const helmetBand = this.add.rectangle(2, -34, 28, 7, 0x1b5e20, 0.95);
        helmetBand.setStrokeStyle(1, 0xc8e6c9, 0.45);

        this.playerWeapon = this.add.rectangle(43, -3, 66, 13, 0x78909c);
        this.playerWeapon.setOrigin(0.08, 0.5);
        this.playerWeapon.setStrokeStyle(2, 0xeceff1);

        const barrel = this.add.rectangle(78, -3, 20, 6, 0xcfd8dc);
        const muzzle = this.add.rectangle(91, -3, 9, 8, 0xffffff);

        this.player.add([
            this.playerShadow,
            this.playerFeetLeft,
            this.playerFeetRight,
            backpack,
            this.playerBody,
            armorPlate,
            this.playerArmLeft,
            this.playerArmRight,
            this.playerHead,
            this.playerHair,
            this.playerFace,
            helmetBand,
            this.playerWeapon,
            barrel,
            muzzle
        ]);

        this.player.setDepth(25);
    }

    createInput() {
        const keyboard = this.input.keyboard;

        if (!keyboard) {
            throw new Error("Keyboard input is not available.");
        }

        this.keys = keyboard.addKeys({
            W: Phaser.Input.Keyboard.KeyCodes.W,
            A: Phaser.Input.Keyboard.KeyCodes.A,
            S: Phaser.Input.Keyboard.KeyCodes.S,
            D: Phaser.Input.Keyboard.KeyCodes.D,
            R: Phaser.Input.Keyboard.KeyCodes.R,
            T: Phaser.Input.Keyboard.KeyCodes.T,
            F: Phaser.Input.Keyboard.KeyCodes.F,
            C: Phaser.Input.Keyboard.KeyCodes.C,
            ONE: Phaser.Input.Keyboard.KeyCodes.ONE,
            TWO: Phaser.Input.Keyboard.KeyCodes.TWO,
            THREE: Phaser.Input.Keyboard.KeyCodes.THREE
        });
    }

    createCrosshair() {
        this.crosshair = this.add.graphics();
        this.crosshair.setDepth(300);
    }

    createHUD() {
        this.uiShadow = setFixedUI(this.add.rectangle(20, 18, 514, 520, 0x000000, 0.22).setOrigin(0, 0), 188);
        this.uiPanel = setFixedUI(this.add.rectangle(16, 14, 514, 520, 0x102028, 0.86).setOrigin(0, 0), 190);
        this.uiPanel.setStrokeStyle(2, 0x4fc3f7, 0.28);

        const headerBar = setFixedUI(this.add.rectangle(16, 14, 514, 42, 0x15313d, 0.95).setOrigin(0, 0), 191);
        headerBar.setStrokeStyle(1, 0x4fc3f7, 0.16);

        this.uiTitle = setFixedUI(this.add.text(30, 23, "Project Outbreak v0.0.23", {
            fontSize: "26px",
            color: "#ffffff",
            fontStyle: "bold"
        }), 192);

        this.weaponText = setFixedUI(this.add.text(30, 68, "", {
            fontSize: "20px",
            color: "#ffffff"
        }), 192);
        this.weaponText.setWordWrapWidth(445);

        this.ammoText = setFixedUI(this.add.text(30, 96, "", {
            fontSize: "18px",
            color: "#ffe082"
        }), 192);
        this.ammoText.setWordWrapWidth(445);

        this.healthText = setFixedUI(this.add.text(30, 124, "", {
            fontSize: "19px",
            color: "#a5d6a7"
        }), 192);

        this.levelText = setFixedUI(this.add.text(30, 150, "", {
            fontSize: "19px",
            color: "#4fc3f7"
        }), 192);

        this.accountText = setFixedUI(this.add.text(30, 176, "", {
            fontSize: "17px",
            color: "#ce93d8"
        }), 192);
        this.accountText.setWordWrapWidth(445);

        this.coinText = setFixedUI(this.add.text(30, 200, "", {
            fontSize: "17px",
            color: "#ffd54f"
        }), 192);
        this.coinText.setWordWrapWidth(445);

        this.pointsText = setFixedUI(this.add.text(30, 224, "", {
            fontSize: "17px",
            color: "#ffcc80"
        }), 192);
        this.pointsText.setWordWrapWidth(445);

        this.xpBarBack = setFixedUI(this.add.rectangle(30, 260, 424, 18, 0x263238).setOrigin(0, 0.5), 200);
        this.xpBarFill = setFixedUI(this.add.rectangle(30, 260, 1, 18, 0x4fc3f7).setOrigin(0, 0.5), 201);

        this.killText = setFixedUI(this.add.text(30, 282, "", {
            fontSize: "17px",
            color: "#ffffff"
        }), 192);
        this.killText.setWordWrapWidth(445);

        this.statusText = setFixedUI(this.add.text(30, 308, "", {
            fontSize: "16px",
            color: "#cfd8dc"
        }), 192);
        this.statusText.setWordWrapWidth(445);

        this.difficultyText = setFixedUI(this.add.text(30, 334, "", {
            fontSize: "16px",
            color: "#ffab91"
        }), 192);
        this.difficultyText.setWordWrapWidth(445);

        this.skillText = setFixedUI(this.add.text(30, 360, "", {
            fontSize: "15px",
            color: "#ffcc80"
        }), 192);
        this.skillText.setWordWrapWidth(465);

        this.questText = setFixedUI(this.add.text(30, 386, "", {
            fontSize: "15px",
            color: "#fff59d"
        }), 192);
        this.questText.setWordWrapWidth(465);

        this.eventText = setFixedUI(this.add.text(30, 418, "", {
            fontSize: "15px",
            color: "#ffab91"
        }), 192);
        this.eventText.setWordWrapWidth(465);

        this.mapText = setFixedUI(this.add.text(30, 452, "", {
            fontSize: "15px",
            color: "#b0bec5"
        }), 192);
        this.mapText.setWordWrapWidth(465);

        this.minimapGraphics = setFixedUI(this.add.graphics(), 206);

        this.fpsText = setFixedUI(this.add.text(GAME_WIDTH - 148, 18, "", {
            fontSize: "19px",
            color: "#cfd8dc",
            backgroundColor: "#102028",
            padding: { x: 8, y: 4 }
        }), 205);

        this.tipText = setFixedUI(this.add.text(24, GAME_HEIGHT - 52, "WASD移動｜左鍵射擊｜F自動｜T砲臺｜1雷｜2補｜3EMP｜注意戰局事件", {
            fontSize: "18px",
            color: "#d8e3e7",
            backgroundColor: "#102028",
            padding: { x: 12, y: 8 }
        }), 200);
        this.tipText.setWordWrapWidth(850);
    }

    toggleAutoFire() {
        this.autoFireEnabled = !this.autoFireEnabled;

        if (this.profileData) {
            this.profileData.autoFireEnabled = this.autoFireEnabled;
            if (this.isAuthenticated) {
                this.saveData();
            }
        }

        this.createUpgradeToast(`自動射擊：${this.autoFireEnabled ? "開啟" : "關閉"}`);
    }

    formatSurvivalTime(seconds) {
        const total = Math.max(0, Math.floor(seconds));
        const min = Math.floor(total / 60);
        const sec = total % 60;
        return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
    }

    updateRegen(deltaSeconds) {
        if (this.regenRate <= 0 || this.playerHealth <= 0 || this.playerHealth >= this.playerMaxHealth) {
            return;
        }

        this.regenCarry += this.regenRate * deltaSeconds;

        if (this.regenCarry >= 1) {
            const heal = Math.floor(this.regenCarry);
            this.regenCarry -= heal;
            this.playerHealth = Math.min(this.playerMaxHealth, this.playerHealth + heal);
        }
    }

    activateBossScene() {
        this.bossSceneActive = true;
        this.bossPulseTimer = 0;
        this.cameras.main.setBackgroundColor("#3b1720");
        this.cameras.main.flash(260, 180, 20, 35);
        this.cameras.main.shake(420, 0.009);

        if (!this.bossOverlay || !this.bossOverlay.active) {
            this.bossOverlay = setFixedUI(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x8b0000, 0.12), 120);
        }

        if (!this.bossVignette || !this.bossVignette.active) {
            this.bossVignette = setFixedUI(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.18), 121);
            this.bossVignette.setStrokeStyle(18, 0xff1744, 0.45);
        }

        const warning = setFixedUI(this.add.text(GAME_WIDTH / 2, 120, "⚠ BOSS 來襲 ⚠", {
            fontSize: "54px",
            color: "#ffebee",
            fontStyle: "bold",
            backgroundColor: "#b71c1c",
            padding: { x: 28, y: 14 }
        }).setOrigin(0.5), 650);

        this.bossWarningText = warning;

        this.tweens.add({
            targets: warning,
            scaleX: 1.12,
            scaleY: 1.12,
            duration: 260,
            yoyo: true,
            repeat: 5,
            onComplete: () => warning.destroy()
        });
    }

    updateBossScene(deltaSeconds) {
        if (!this.bossSceneActive) {
            return;
        }

        const bossAlive = this.enemies.some((enemy) => enemy.active && enemy.isBoss);

        this.bossPulseTimer += deltaSeconds;
        const pulseAlpha = 0.10 + Math.sin(this.bossPulseTimer * 5) * 0.045;

        if (this.bossOverlay && this.bossOverlay.active) {
            this.bossOverlay.setAlpha(Phaser.Math.Clamp(pulseAlpha, 0.05, 0.18));
        }

        if (!bossAlive) {
            this.bossSceneActive = false;
            this.cameras.main.setBackgroundColor("#203229");

            if (this.bossOverlay && this.bossOverlay.active) {
                this.tweens.add({
                    targets: this.bossOverlay,
                    alpha: 0,
                    duration: 420,
                    onComplete: () => {
                        if (this.bossOverlay) this.bossOverlay.destroy();
                        this.bossOverlay = null;
                    }
                });
            }

            if (this.bossVignette && this.bossVignette.active) {
                this.tweens.add({
                    targets: this.bossVignette,
                    alpha: 0,
                    duration: 420,
                    onComplete: () => {
                        if (this.bossVignette) this.bossVignette.destroy();
                        this.bossVignette = null;
                    }
                });
            }
        }
    }

    updateSkillCooldowns(deltaSeconds) {
        this.grenadeCooldown = Math.max(0, this.grenadeCooldown - deltaSeconds);
        this.medkitCooldown = Math.max(0, this.medkitCooldown - deltaSeconds);
        this.empCooldown = Math.max(0, this.empCooldown - deltaSeconds);
    }

    createExplosion(x, y, radius, damage, color = 0xff7043) {
        const ring = this.add.circle(x, y, 16, color, 0.35);
        ring.setStrokeStyle(4, color, 0.9);
        ring.setDepth(90);

        this.tweens.add({
            targets: ring,
            radius,
            alpha: 0,
            duration: 260,
            ease: "Cubic.easeOut",
            onComplete: () => ring.destroy()
        });

        let hitCount = 0;
        for (const enemy of this.enemies) {
            if (!enemy.active) continue;
            const dist = distanceBetween(x, y, enemy.x, enemy.y);
            if (dist <= radius + enemy.radius) {
                const falloff = Phaser.Math.Clamp(1 - dist / (radius + enemy.radius), 0.25, 1);
                const killed = enemy.takeDamage(Math.floor(damage * falloff));
                hitCount += 1;

                if (killed) {
                    const fakeEnemy = {
                        x: enemy.x,
                        y: enemy.y,
                        xpValue: enemy.xpValue,
                        isBoss: enemy.isBoss,
                        isElite: enemy.isElite,
                        enemyType: enemy.enemyType,
                        active: true,
                        destroy: () => {}
                    };
                    this.killEnemyWithRewards(fakeEnemy);
                }
            }
        }

        this.enemies = this.enemies.filter((enemy) => enemy.active);
        return hitCount;
    }

    useGrenadeSkill() {
        if (this.grenadeCooldown > 0) {
            this.createUpgradeToast(`手榴彈冷卻 ${this.grenadeCooldown.toFixed(1)}s`);
            return;
        }

        const pointer = this.input.activePointer;
        const x = pointer.worldX;
        const y = pointer.worldY;

        this.grenadeCooldown = this.grenadeCooldownMax;
        this.createExplosion(x, y, this.grenadeRadius, this.grenadeDamage, 0xff7043);
        this.cameras.main.shake(130, 0.004);
        this.audio?.sfx("explosion");
        this.createUpgradeToast("手榴彈！");
    }

    useMedkitSkill() {
        if (this.medkitCooldown > 0) {
            this.createUpgradeToast(`急救包冷卻 ${this.medkitCooldown.toFixed(1)}s`);
            return;
        }

        if (this.playerHealth >= this.playerMaxHealth) {
            this.createUpgradeToast("生命已滿");
            return;
        }

        this.medkitCooldown = this.medkitCooldownMax;
        this.playerHealth = Math.min(this.playerMaxHealth, this.playerHealth + this.medkitHeal);

        const healEffect = this.add.circle(this.player.x, this.player.y, 30, 0x81c784, 0.35);
        healEffect.setDepth(95);
        this.tweens.add({
            targets: healEffect,
            radius: 90,
            alpha: 0,
            duration: 380,
            onComplete: () => healEffect.destroy()
        });

        this.audio?.sfx("level");
        this.createUpgradeToast(`急救 +${this.medkitHeal}`);
    }

    useEmpSkill() {
        if (this.empCooldown > 0) {
            this.createUpgradeToast(`EMP 冷卻 ${this.empCooldown.toFixed(1)}s`);
            return;
        }

        this.empCooldown = this.empCooldownMax;
        const hit = this.createExplosion(this.player.x, this.player.y, this.empRadius, this.empDamage, 0x7e57c2);

        for (const enemy of this.enemies) {
            if (!enemy.active) continue;
            if (distanceBetween(this.player.x, this.player.y, enemy.x, enemy.y) <= this.empRadius + enemy.radius) {
                enemy.speed = Math.max(18, enemy.speed * 0.62);
                this.tweens.add({
                    targets: enemy,
                    alpha: 0.45,
                    duration: 120,
                    yoyo: true,
                    repeat: 2,
                    onComplete: () => {
                        if (enemy.active) enemy.alpha = 1;
                    }
                });
            }
        }

        this.cameras.main.flash(120, 120, 80, 255);
        this.audio?.sfx("explosion");
        this.createUpgradeToast(`EMP 命中 ${hit}`);
    }

    updateSupplyCrates(deltaSeconds) {
        for (const crate of this.supplyCrates) {
            if (!crate.active) continue;

            const collected = crate.updateCrate(deltaSeconds, this.player.x, this.player.y, this.magnetRadius);
            if (collected) {
                this.collectSupplyCrate(crate);
                crate.destroy();
            }
        }

        this.supplyCrates = this.supplyCrates.filter((crate) => crate.active);
    }

    spawnSupplyCrate(x, y, value = 1) {
        if (this.supplyCrates.length >= MAX_SUPPLY_CRATES) {
            return;
        }

        const crate = new SupplyCrate(this, x + Phaser.Math.Between(-22, 22), y + Phaser.Math.Between(-22, 22), value);
        this.supplyCrates.push(crate);
    }

    collectSupplyCrate(crate) {
        const roll = Phaser.Math.Between(1, 100);

        if (roll <= 28) {
            const coins = 8 + crate.value * 4 + Phaser.Math.Between(0, 10);
            this.sessionCoins += coins;
            this.totalCoins += coins;
            this.createUpgradeToast(`補給箱：金幣 +${coins}`);
        } else if (roll <= 54) {
            const points = 18 + crate.value * 7 + Phaser.Math.Between(0, 8);
            this.sessionPoints += points;
            this.createUpgradeToast(`補給箱：點數 +${points}`);
        } else if (roll <= 76) {
            const heal = 16 + crate.value * 8;
            this.playerHealth = Math.min(this.playerMaxHealth, this.playerHealth + heal);
            this.createUpgradeToast(`補給箱：回血 +${heal}`);
        } else {
            const xp = 25 + crate.value * 12;
            this.gainXP(xp);
            this.createUpgradeToast(`補給箱：經驗 +${xp}`);
        }

        this.audio?.sfx("crate");
        this.createCoinCollectEffect(crate.x, crate.y);
        this.updateQuestProgress("crate", 1);
    }

    createNewQuest() {
        const pool = [
            {
                type: "kills",
                title: "清理感染",
                target: 18 + this.questCompletedCount * 4,
                progress: 0,
                rewardPoints: 45 + this.questCompletedCount * 12,
                rewardCoins: 10 + this.questCompletedCount * 4
            },
            {
                type: "survive",
                title: "堅守陣地",
                target: 35 + this.questCompletedCount * 8,
                progress: 0,
                rewardPoints: 60 + this.questCompletedCount * 10,
                rewardCoins: 14 + this.questCompletedCount * 4
            },
            {
                type: "coins",
                title: "回收資源",
                target: 35 + this.questCompletedCount * 8,
                progress: 0,
                rewardPoints: 50 + this.questCompletedCount * 10,
                rewardCoins: 18 + this.questCompletedCount * 5
            },
            {
                type: "crate",
                title: "搜刮補給",
                target: 2 + Math.floor(this.questCompletedCount / 3),
                progress: 0,
                rewardPoints: 55 + this.questCompletedCount * 10,
                rewardCoins: 16 + this.questCompletedCount * 4
            }
        ];

        if (this.bossCount > 0 || this.survivalTime > 60) {
            pool.push({
                type: "boss",
                title: "獵殺 Boss",
                target: 1,
                progress: 0,
                rewardPoints: 120 + this.questCompletedCount * 18,
                rewardCoins: 40 + this.questCompletedCount * 8
            });
        }

        this.activeQuest = Phaser.Utils.Array.GetRandom(pool);
        this.activeQuest.startTime = Math.floor(this.survivalTime);
        this.createUpgradeToast(`新任務：${this.activeQuest.title}`);
    }

    updateQuestProgress(type = null, amount = 0) {
        if (!this.activeQuest) {
            this.createNewQuest();
            return;
        }

        if (this.activeQuest.type === "survive") {
            const startTime = Number(this.activeQuest.startTime) || 0;
            this.activeQuest.progress = Math.min(this.activeQuest.target, Math.max(0, Math.floor(this.survivalTime) - startTime));
        } else if (type === this.activeQuest.type) {
            this.activeQuest.progress = Math.min(this.activeQuest.target, this.activeQuest.progress + amount);
        }

        if (this.activeQuest.progress >= this.activeQuest.target) {
            this.sessionPoints += this.activeQuest.rewardPoints;
            this.sessionCoins += this.activeQuest.rewardCoins;
            this.totalCoins += this.activeQuest.rewardCoins;
            this.questCompletedCount += 1;
            this.createUpgradeToast(`任務完成：${this.activeQuest.title}`);
            this.activeQuest = null;
            this.createNewQuest();
        }
    }

    killEnemyWithRewards(enemy) {
        if (!enemy || !enemy.active) return;

        const enemyX = enemy.x;
        const enemyY = enemy.y;
        const xpValue = enemy.xpValue || 10;
        const wasBoss = !!enemy.isBoss;

        enemy.destroy();

        this.killCount += 1;
        const pointGain = wasBoss ? 65 : Math.max(3, Math.floor(xpValue / 4));
        this.sessionPoints += pointGain;

        this.createKillEffect(enemyX, enemyY);
        this.spawnXPOrb(enemyX, enemyY, xpValue);
        this.spawnCoins(enemyX, enemyY, this.getCoinDropValue(enemy, xpValue));

        if (Phaser.Math.FloatBetween(0, 1) <= this.supplyDropChance + (wasBoss ? 0.6 : 0)) {
            this.spawnSupplyCrate(enemyX, enemyY, wasBoss ? 4 : enemy.isElite ? 2 : 1);
        }

        this.updateQuestProgress("kills", 1);
        if (wasBoss) {
            this.updateQuestProgress("boss", 1);
        }
    }

    updateRunEvents(deltaSeconds) {
        if (this.isInMenu || this.isChoosingUpgrade || this.isGameOver) return;

        this.nextRunEventIn -= deltaSeconds;
        this.eventPulseTimer += deltaSeconds;

        if (this.nextRunEventIn <= 0) {
            this.triggerRandomRunEvent();
            this.nextRunEventIn = Phaser.Math.Between(24, 38);
        }
    }

    triggerRandomRunEvent() {
        const pool = ["toxic", "capture", "ambush", "supply", "crossfire"];
        const choice = Phaser.Utils.Array.GetRandom(pool);

        if (choice === "toxic") {
            this.spawnToxicHazardEvent();
        } else if (choice === "capture") {
            this.spawnCapturePointEvent();
        } else if (choice === "ambush") {
            this.spawnAmbushEvent();
        } else if (choice === "supply") {
            this.spawnSupplyDropEvent();
        } else {
            this.spawnCrossfireEvent();
        }
    }

    announceRunEvent(text, color = "#ffecb3") {
        this.currentRunEvent = text;
        this.createUpgradeToast(text);

        const banner = setFixedUI(this.add.text(GAME_WIDTH / 2, 170, text, {
            fontSize: "36px",
            color,
            fontStyle: "bold",
            backgroundColor: "#102028",
            padding: { x: 22, y: 10 }
        }).setOrigin(0.5), 660);

        this.tweens.add({
            targets: banner,
            y: 136,
            alpha: 0,
            delay: 900,
            duration: 600,
            onComplete: () => banner.destroy()
        });
    }

    getSafeEventPosition(distanceMin = 320, distanceMax = 720, radius = 60) {
        for (let i = 0; i < 32; i++) {
            const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
            const distance = Phaser.Math.Between(distanceMin, distanceMax);
            const x = Phaser.Math.Clamp(this.player.x + Math.cos(angle) * distance, 80, WORLD_WIDTH - 80);
            const y = Phaser.Math.Clamp(this.player.y + Math.sin(angle) * distance, 80, WORLD_HEIGHT - 80);

            if (!this.isCircleBlocked(x, y, radius)) {
                return { x, y };
            }
        }

        return this.findSafePositionNear(this.player.x, this.player.y, radius + 10);
    }

    spawnToxicHazardEvent() {
        this.announceRunEvent("事件：感染毒霧擴散", "#ffcdd2");

        if (this.hazardZones.length >= MAX_HAZARD_ZONES) {
            return;
        }

        const amount = Math.min(3, MAX_HAZARD_ZONES - this.hazardZones.length);
        for (let i = 0; i < amount; i++) {
            const pos = this.getSafeEventPosition(260, 760, 80);
            this.createHazardZone(pos.x, pos.y, Phaser.Math.Between(95, 145), 18 + this.wave * 0.6, 7 + this.wave * 0.35);
        }
    }

    createHazardZone(x, y, radius, duration, damagePerSecond) {
        if (this.hazardZones.length >= MAX_HAZARD_ZONES) {
            return;
        }

        const g = this.add.graphics();
        g.setDepth(12);

        const zone = {
            x,
            y,
            radius,
            duration,
            maxDuration: duration,
            damagePerSecond,
            pulse: Phaser.Math.FloatBetween(0, Math.PI * 2),
            graphics: g
        };

        this.hazardZones.push(zone);
    }

    updateHazardZones(deltaSeconds) {
        this.hazardDamageTimer -= deltaSeconds;

        for (const zone of this.hazardZones) {
            zone.duration -= deltaSeconds;
            zone.pulse += deltaSeconds * 4;

            const alpha = 0.18 + Math.sin(zone.pulse) * 0.06;
            if (zone.graphics && zone.graphics.active !== false) {
                zone.graphics.clear();
                zone.graphics.fillStyle(0x7b1fa2, Phaser.Math.Clamp(alpha, 0.08, 0.24));
                zone.graphics.fillCircle(zone.x, zone.y, zone.radius);
                zone.graphics.lineStyle(4, 0xff1744, 0.35);
                zone.graphics.strokeCircle(zone.x, zone.y, zone.radius);
            }

            if (distanceBetween(this.player.x, this.player.y, zone.x, zone.y) <= zone.radius + this.playerRadius) {
                if (this.hazardDamageTimer <= 0) {
                    const damage = Math.max(1, Math.floor(zone.damagePerSecond * (1 - this.damageReduction)));
                    this.playerHealth = Math.max(0, this.playerHealth - damage);
                    this.hazardDamageTimer = 0.5;
                    this.flashPlayer();

                    if (this.playerHealth <= 0) {
                        this.gameOver();
                    }
                }
            }
        }

        for (const zone of this.hazardZones) {
            if (zone.duration <= 0 && zone.graphics) {
                zone.graphics.destroy();
            }
        }

        this.hazardZones = this.hazardZones.filter((zone) => zone.duration > 0);
    }

    spawnCapturePointEvent() {
        if (this.captureZones.length >= MAX_CAPTURE_ZONES) {
            this.announceRunEvent("事件：補給點訊號干擾", "#fff59d");
            return;
        }

        const pos = this.getSafeEventPosition(360, 820, 90);
        const required = 7 + Math.min(8, this.wave);

        const graphics = this.add.graphics();
        graphics.setDepth(14);

        const label = this.add.text(pos.x, pos.y - 84, "佔領補給點", {
            fontSize: "22px",
            color: "#fff59d",
            fontStyle: "bold",
            backgroundColor: "#102028",
            padding: { x: 8, y: 4 }
        }).setOrigin(0.5).setDepth(80);

        const zone = {
            x: pos.x,
            y: pos.y,
            radius: 92,
            progress: 0,
            required,
            life: 32,
            graphics,
            label
        };

        this.captureZones.push(zone);
        this.announceRunEvent("事件：佔領補給點", "#fff59d");
    }

    updateCaptureZones(deltaSeconds) {
        for (const zone of this.captureZones) {
            zone.life -= deltaSeconds;

            const inside = distanceBetween(this.player.x, this.player.y, zone.x, zone.y) <= zone.radius + this.playerRadius;
            if (inside) {
                zone.progress += deltaSeconds;
            } else {
                zone.progress = Math.max(0, zone.progress - deltaSeconds * 0.35);
            }

            const ratio = Phaser.Math.Clamp(zone.progress / zone.required, 0, 1);
            if (zone.graphics && zone.graphics.active !== false) {
                zone.graphics.clear();
                zone.graphics.fillStyle(0x1565c0, inside ? 0.22 : 0.12);
                zone.graphics.fillCircle(zone.x, zone.y, zone.radius);
                zone.graphics.lineStyle(5, inside ? 0x4fc3f7 : 0x90a4ae, 0.7);
                zone.graphics.strokeCircle(zone.x, zone.y, zone.radius);
                zone.graphics.lineStyle(8, 0xffd54f, 0.95);
                zone.graphics.beginPath();
                zone.graphics.arc(zone.x, zone.y, zone.radius + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
                zone.graphics.strokePath();
            }

            if (zone.label && zone.label.active !== false) {
                zone.label.setText(`佔領補給點 ${Math.floor(zone.progress)}/${zone.required}s`);
            }

            if (zone.progress >= zone.required) {
                this.completeCaptureZone(zone);
                zone.life = -1;
            }
        }

        for (const zone of this.captureZones) {
            if (zone.life <= 0) {
                if (zone.graphics) zone.graphics.destroy();
                if (zone.label) zone.label.destroy();
            }
        }

        this.captureZones = this.captureZones.filter((zone) => zone.life > 0);
    }

    completeCaptureZone(zone) {
        this.captureCompletedCount += 1;
        const points = 85 + this.wave * 8;
        const coins = 25 + this.wave * 3;

        this.sessionPoints += points;
        this.sessionCoins += coins;
        this.totalCoins += coins;
        this.spawnSupplyCrate(zone.x, zone.y, 3);
        this.spawnSupplyCrate(zone.x + 35, zone.y + 20, 2);

        this.createUpgradeToast(`佔領成功：點數 +${points} 金幣 +${coins}`);
        this.saveData();
    }

    spawnAmbushEvent() {
        this.announceRunEvent("事件：殭屍包圍", "#ffab91");

        const room = Math.max(0, this.getEnemyCap() - this.enemies.length);
        const amount = Math.min(room, 7 + Math.min(10, this.wave * 2));
        for (let i = 0; i < amount; i++) {
            this.spawnEnemyNearPlayer();
        }

        this.cameras.main.shake(180, 0.004);
    }

    spawnSupplyDropEvent() {
        this.announceRunEvent("事件：補給空投", "#ffe082");

        for (let i = 0; i < 3; i++) {
            const pos = this.getSafeEventPosition(220, 680, 40);
            this.spawnSupplyCrate(pos.x, pos.y, 2);
        }
    }

    spawnCrossfireEvent() {
        this.announceRunEvent("事件：酸液遠程怪出現", "#ce93d8");

        const room = Math.max(0, this.getEnemyCap() - this.enemies.length);
        const amount = Math.min(3, room);
        for (let i = 0; i < amount; i++) {
            this.spawnSpitterNearPlayer();
        }
    }

    spawnSpitterNearPlayer() {
        if (this.enemies.length >= this.getEnemyCap()) {
            return;
        }

        const pos = this.getSafeEventPosition(650, 980, 36);
        const difficulty = DIFFICULTY_LIBRARY[this.selectedDifficultyId] || DIFFICULTY_LIBRARY.normal;

        const enemyConfig = {
            type: "Acid Spitter",
            health: Math.floor((90 + this.wave * 9) * difficulty.enemyHealth),
            speed: Math.floor((78 + this.wave * 2) * difficulty.enemySpeed),
            damage: Math.floor((8 + this.wave * 0.8) * difficulty.enemyDamage),
            radius: 23,
            xpValue: 20 + this.wave * 2,
            color: 0x7e57c2,
            strokeColor: 0xe1bee7
        };

        const enemy = new Enemy(this, pos.x, pos.y, enemyConfig);
        enemy.isSpitter = true;
        enemy.shootCooldown = Phaser.Math.FloatBetween(0.8, 1.8);
        enemy.shootInterval = Math.max(1.25, 2.6 - this.wave * 0.04);
        enemy.projectileDamage = Math.floor(9 + this.wave * 0.8);
        this.enemies.push(enemy);
    }

    updateHostileProjectiles(deltaSeconds) {
        for (const projectile of this.hostileProjectiles) {
            if (!projectile.active) continue;
            projectile.updateProjectile(deltaSeconds, this.obstacles);
        }

        this.hostileProjectiles = this.hostileProjectiles.filter((projectile) => projectile.active);
    }

    fireEnemyProjectile(enemy) {
        if (this.hostileProjectiles.length >= MAX_HOSTILE_PROJECTILES) {
            const old = this.hostileProjectiles.shift();
            if (old && old.destroy) old.destroy();
        }

        const angle = Phaser.Math.Angle.Between(enemy.x, enemy.y, this.player.x, this.player.y);
        const projectile = new HostileProjectile(
            this,
            enemy.x + Math.cos(angle) * (enemy.radius + 8),
            enemy.y + Math.sin(angle) * (enemy.radius + 8),
            angle,
            420 + this.wave * 8,
            enemy.projectileDamage || enemy.damage || 8,
            0xb388ff
        );

        this.hostileProjectiles.push(projectile);
    }

    checkPlayerProjectileCollisions() {
        if (this.playerInvincibleTimer > 0) return;

        for (const projectile of this.hostileProjectiles) {
            if (!projectile.active) continue;

            if (distanceBetween(projectile.x, projectile.y, this.player.x, this.player.y) <= projectile.radius + this.playerRadius) {
                const finalDamage = Math.max(1, Math.floor(projectile.damage * (1 - this.damageReduction)));
                this.playerHealth = Math.max(0, this.playerHealth - finalDamage);
                this.playerInvincibleTimer = 0.32;
                projectile.destroy();
                this.flashPlayer();
                this.cameras.main.shake(80, 0.004);

                if (this.playerHealth <= 0) {
                    this.gameOver();
                }
                break;
            }
        }

        this.hostileProjectiles = this.hostileProjectiles.filter((projectile) => projectile.active);
    }

    updateDepthSorting() {
        if (this.player) {
            this.player.setDepth(30 + this.player.y / 100);
        }

        for (const enemy of this.enemies) {
            if (enemy.active) enemy.setDepth(25 + enemy.y / 100);
        }

        for (const companion of this.companions) {
            if (companion.active) companion.setDepth(35 + companion.y / 100);
        }

        for (const turret of this.turrets) {
            if (turret.active) turret.setDepth(28 + turret.y / 100);
        }
    }

    updatePlayerMovement(deltaSeconds) {
        let moveX = 0;
        let moveY = 0;

        if (this.keys.W.isDown) moveY -= 1;
        if (this.keys.S.isDown) moveY += 1;
        if (this.keys.A.isDown) moveX -= 1;
        if (this.keys.D.isDown) moveX += 1;

        const length = Math.hypot(moveX, moveY);
        let isMoving = false;

        if (length > 0) {
            moveX /= length;
            moveY /= length;
            isMoving = true;
        }

        const oldX = this.player.x;
        const oldY = this.player.y;

        this.player.x += moveX * this.playerSpeed * deltaSeconds;
        if (this.isPlayerTouchingObstacle()) {
            this.player.x = oldX;
        }

        this.player.y += moveY * this.playerSpeed * deltaSeconds;
        if (this.isPlayerTouchingObstacle()) {
            this.player.y = oldY;
        }

        this.player.x = Phaser.Math.Clamp(this.player.x, 30, WORLD_WIDTH - 30);
        this.player.y = Phaser.Math.Clamp(this.player.y, 30, WORLD_HEIGHT - 30);

        if (isMoving) {
            this.walkTimer += deltaSeconds * 12;
        }

        const footOffset = isMoving ? Math.sin(this.walkTimer) * 5 : 0;
        const bodyBob = isMoving ? Math.abs(Math.sin(this.walkTimer * 0.8)) * 1.2 : 0;

        this.playerFeetLeft.y = 20 + footOffset;
        this.playerFeetRight.y = 20 - footOffset;
        this.playerHead.y = -25 + bodyBob;
        this.playerHair.y = -32 + bodyBob;
        this.playerFace.y = -25 + bodyBob;
        this.playerBody.y = 6 + bodyBob * 0.6;

        this.playerArmLeft.angle = 82 + (isMoving ? Math.sin(this.walkTimer) * 7 : 0);
        this.playerArmRight.angle = 82 - (isMoving ? Math.sin(this.walkTimer) * 7 : 0);
    }

    isPlayerTouchingObstacle() {
        for (const obstacle of this.obstacles) {
            if (circleRectOverlap(this.player.x, this.player.y, this.playerRadius, obstacle.bounds)) {
                return true;
            }
        }
        return false;
    }

    updatePlayerAim() {
        let angle;

        if (this.autoFireEnabled) {
            const target = this.findNearestEnemy(this.player.x, this.player.y, 900);
            if (target) {
                angle = Phaser.Math.Angle.Between(this.player.x, this.player.y, target.x, target.y);
            }
        }

        if (angle === undefined) {
            const pointer = this.input.activePointer;
            angle = Phaser.Math.Angle.Between(
                this.player.x,
                this.player.y,
                pointer.worldX,
                pointer.worldY
            );
        }

        this.player.rotation = angle;
    }

    updateWeapon(deltaSeconds) {
        if (this.fireCooldown > 0) {
            this.fireCooldown -= deltaSeconds;
        }

        if (this.autoFireEnabled) {
            const target = this.findNearestEnemy(this.player.x, this.player.y, 900);
            if (target) {
                this.tryShoot(target);
            }
            return;
        }

        if (this.input.activePointer.isDown) {
            this.tryShoot();
        }
    }

    tryShoot(target = null) {
        if (this.fireCooldown > 0) return;

        let angle;

        if (target) {
            angle = Phaser.Math.Angle.Between(
                this.player.x,
                this.player.y,
                target.x,
                target.y
            );
        } else {
            const pointer = this.input.activePointer;
            angle = Phaser.Math.Angle.Between(
                this.player.x,
                this.player.y,
                pointer.worldX,
                pointer.worldY
            );
        }

        this.fireCooldown = this.fireInterval;

        const muzzleDistance = 78;
        const muzzleX = this.player.x + Math.cos(angle) * muzzleDistance;
        const muzzleY = this.player.y + Math.sin(angle) * muzzleDistance;

        const pellets = this.weaponPellets || 1;
        const spread = this.weaponSpread || 0;

        for (let i = 0; i < pellets; i++) {
            let pelletAngle = angle;
            if (pellets > 1) {
                const t = pellets === 1 ? 0 : (i / (pellets - 1)) - 0.5;
                pelletAngle = angle + t * spread;
            }

            const bullet = new Bullet(
                this,
                muzzleX,
                muzzleY,
                pelletAngle,
                this.bulletSpeed,
                this.weaponDamage,
                "player",
                this.weaponBulletColor || 0xffe082
            );

            bullet.maxLifeTime = this.weaponBulletLifeTime || 1.35;
            this.bullets.push(bullet);
        }

        this.createMuzzleFlash(muzzleX, muzzleY, angle);
        this.audio?.sfx("shoot");
    }

    createMuzzleFlash(x, y, angle) {
        const flash = this.add.triangle(x, y, 0, -8, 0, 8, 30, 0, 0xfff176);
        flash.setRotation(angle);
        flash.setDepth(35);

        this.tweens.add({
            targets: flash,
            alpha: 0,
            scaleX: 1.7,
            scaleY: 1.7,
            duration: 70,
            onComplete: () => flash.destroy()
        });
    }

    startReload() {
        if (this.isReloading) return;
        if (this.currentAmmo >= this.maxAmmo) return;
        if (this.reserveAmmo <= 0) return;

        this.isReloading = true;
        this.reloadTimer = this.reloadDuration;
    }

    finishReload() {
        const neededAmmo = this.maxAmmo - this.currentAmmo;
        const loadedAmmo = Math.min(neededAmmo, this.reserveAmmo);

        this.currentAmmo += loadedAmmo;
        this.reserveAmmo -= loadedAmmo;

        this.isReloading = false;
        this.reloadTimer = 0;
    }

    updateBullets(deltaSeconds) {
        for (const bullet of this.bullets) {
            if (!bullet.active) continue;
            bullet.updateBullet(deltaSeconds);
        }
        this.bullets = this.bullets.filter((bullet) => bullet.active);
    }

    updateSpawning(deltaSeconds) {
        this.enemySpawnTimer -= deltaSeconds;

        if (this.enemySpawnTimer <= 0) {
            this.enemySpawnTimer = this.enemySpawnInterval;
            this.spawnEnemyNearPlayer();
        }
    }

    spawnEnemyNearPlayer() {
        if (this.enemies.length >= this.getEnemyCap()) {
            return;
        }

        let x = 0;
        let y = 0;
        let tries = 0;

        while (tries < 24) {
            const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
            const distance = Phaser.Math.Between(760, 980);

            x = this.player.x + Math.cos(angle) * distance;
            y = this.player.y + Math.sin(angle) * distance;

            x = Phaser.Math.Clamp(x, 40, WORLD_WIDTH - 40);
            y = Phaser.Math.Clamp(y, 40, WORLD_HEIGHT - 40);

            let blocked = false;
            for (const obstacle of this.obstacles) {
                if (circleRectOverlap(x, y, 30, obstacle.bounds)) {
                    blocked = true;
                    break;
                }
            }

            if (!blocked) break;
            tries++;
        }

        if (this.isCircleBlocked(x, y, 36)) {
            const safe = this.findSafePositionNear(x, y, 36);
            x = safe.x;
            y = safe.y;
        }

        const isFast = Phaser.Math.Between(1, 100) <= Math.min(35, 10 + this.wave * 3);
        const isTank = Phaser.Math.Between(1, 100) <= Math.min(20, this.wave * 2);
        const isSpitter = this.wave >= 2 && Phaser.Math.Between(1, 100) <= Math.min(24, 5 + this.wave * 2);

        let enemyConfig;

        if (isSpitter) {
            enemyConfig = {
                type: "Acid Spitter",
                health: 90 + this.wave * 9,
                speed: 78 + this.wave * 2,
                damage: 8,
                radius: 23,
                xpValue: 20,
                color: 0x7e57c2,
                strokeColor: 0xe1bee7
            };
        } else if (isTank) {
            enemyConfig = {
                type: "Tank Zombie",
                health: 180 + this.wave * 18,
                speed: 58 + this.wave * 2,
                damage: 18,
                radius: 32,
                xpValue: 25,
                color: 0x8d6e63,
                strokeColor: 0xffcc80
            };
        } else if (isFast) {
            enemyConfig = {
                type: "Fast Zombie",
                health: 65 + this.wave * 8,
                speed: 160 + this.wave * 4,
                damage: 8,
                radius: 20,
                xpValue: 14,
                color: 0x8bc34a,
                strokeColor: 0xf1f8e9
            };
        } else {
            enemyConfig = {
                type: "Zombie",
                health: 100 + this.wave * 10,
                speed: 95 + this.wave * 3,
                damage: 10,
                radius: 25,
                xpValue: 10,
                color: 0x66bb6a,
                strokeColor: 0xe8f5e9
            };
        }

        const difficulty = DIFFICULTY_LIBRARY[this.selectedDifficultyId] || DIFFICULTY_LIBRARY.normal;
        enemyConfig.health = Math.floor(enemyConfig.health * difficulty.enemyHealth);
        enemyConfig.speed = Math.floor(enemyConfig.speed * difficulty.enemySpeed);
        enemyConfig.damage = Math.floor(enemyConfig.damage * difficulty.enemyDamage);

        const enemy = new Enemy(this, x, y, enemyConfig);

        if (enemyConfig.type === "Acid Spitter") {
            enemy.isSpitter = true;
            enemy.shootCooldown = Phaser.Math.FloatBetween(0.8, 1.8);
            enemy.shootInterval = Math.max(1.2, 2.6 - this.wave * 0.04);
            enemy.projectileDamage = Math.floor(9 + this.wave * 0.8);
        }

        const eliteChance = Math.min(0.28, 0.05 + this.wave * 0.008);
        if (!enemy.isBoss && Phaser.Math.FloatBetween(0, 1) < eliteChance) {
            enemy.isElite = true;
            enemy.enemyType = `Elite ${enemy.enemyType}`;
            enemy.maxHealth = Math.floor(enemy.maxHealth * 1.65);
            enemy.health = enemy.maxHealth;
            enemy.speed = Math.floor(enemy.speed * 1.08);
            enemy.damage = Math.floor(enemy.damage * 1.22);
            enemy.xpValue = Math.floor(enemy.xpValue * 1.7);
            if (enemy.bodyShape && enemy.bodyShape.setStrokeStyle) {
                enemy.bodyShape.setStrokeStyle(5, 0xffd54f);
            }
            if (enemy.healthBarFill) {
                enemy.updateHealthBar();
            }
        }

        this.enemies.push(enemy);
    }

    spawnBossNearPlayer() {
        if (this.enemies.length > this.getEnemyCap() + 20) {
            const bosses = this.enemies.filter((enemy) => enemy.active && enemy.isBoss);
            const others = this.enemies.filter((enemy) => enemy.active && !enemy.isBoss).slice(0, this.getEnemyCap());
            this.enemies = [...bosses, ...others];
        }

        let x = 0;
        let y = 0;
        let tries = 0;

        while (tries < 30) {
            const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
            const distance = Phaser.Math.Between(860, 1080);
            x = this.player.x + Math.cos(angle) * distance;
            y = this.player.y + Math.sin(angle) * distance;
            x = Phaser.Math.Clamp(x, 80, WORLD_WIDTH - 80);
            y = Phaser.Math.Clamp(y, 80, WORLD_HEIGHT - 80);

            if (!this.isCircleBlocked(x, y, 70)) break;
            tries++;
        }

        if (this.isCircleBlocked(x, y, 70)) {
            const safe = this.findSafePositionNear(x, y, 72);
            x = safe.x;
            y = safe.y;
        }

        const difficulty = DIFFICULTY_LIBRARY[this.selectedDifficultyId] || DIFFICULTY_LIBRARY.normal;
        this.bossCount += 1;

        const bossConfig = {
            type: "Boss Brute",
            health: Math.floor((850 + this.wave * 95 + this.bossCount * 180) * difficulty.enemyHealth),
            speed: Math.floor((64 + this.wave * 2) * difficulty.enemySpeed),
            damage: Math.floor((28 + this.bossCount * 4) * difficulty.enemyDamage),
            radius: 54,
            xpValue: 110 + this.bossCount * 25,
            color: 0x8e24aa,
            strokeColor: 0xf3e5f5
        };

        const boss = new Enemy(this, x, y, bossConfig);
        boss.isBoss = true;
        boss.setScale(1.15);
        this.enemies.push(boss);

        this.audio?.sfx("boss");
        this.activateBossScene();
        this.createUpgradeToast(`Boss 出現：第 ${this.bossCount} 隻`);
    }

    updateEnemies(deltaSeconds) {
        for (const enemy of this.enemies) {
            if (!enemy.active) continue;

            enemy.updateEnemy(deltaSeconds, this.player.x, this.player.y, this.obstacles);

            if (enemy.isSpitter) {
                enemy.shootCooldown -= deltaSeconds;
                const dist = distanceBetween(enemy.x, enemy.y, this.player.x, this.player.y);

                if (dist <= 720 && enemy.shootCooldown <= 0) {
                    enemy.shootCooldown = enemy.shootInterval || 2.2;
                    this.fireEnemyProjectile(enemy);
                }
            }
        }

        this.enemies = this.enemies.filter((enemy) => enemy.active);
    }

    updateCompanions(deltaSeconds) {
        for (const companion of this.companions) {
            if (!companion.active) continue;
            companion.updateCompanion(deltaSeconds, this);
        }
        this.companions = this.companions.filter((companion) => companion.active);
    }

    updateTurrets(deltaSeconds) {
        for (const turret of this.turrets) {
            if (!turret.active) continue;
            turret.updateTurret(deltaSeconds, this);
        }

        this.turrets = this.turrets.filter((turret) => turret.active);
    }

    buyTurretInRun() {
        if (this.isInMenu || this.isChoosingUpgrade || this.isGameOver) {
            return;
        }

        if (this.turrets.length >= MAX_TURRETS) {
            this.createUpgradeToast(`砲臺上限：${MAX_TURRETS}`);
            return;
        }

        if (this.sessionPoints < this.turretCost) {
            this.createUpgradeToast(`點數不足：砲臺需要 ${this.turretCost}`);
            return;
        }

        const pointer = this.input.activePointer;
        let x = pointer.worldX;
        let y = pointer.worldY;

        if (distanceBetween(x, y, this.player.x, this.player.y) > 360) {
            const angle = Phaser.Math.Angle.Between(this.player.x, this.player.y, x, y);
            x = this.player.x + Math.cos(angle) * 240;
            y = this.player.y + Math.sin(angle) * 240;
        }

        if (this.isCircleBlocked(x, y, 36)) {
            const safe = this.findSafePositionNear(x, y, 40);
            x = safe.x;
            y = safe.y;
        }

        this.sessionPoints -= this.turretCost;

        const turret = new Turret(this, x, y, 1);
        this.turrets.push(turret);
        this.turretCost = Math.floor(this.turretCost * 1.35 + 35);

        this.createUpgradeToast("已部署砲臺");
    }

    updateXPOrbs(deltaSeconds) {
        for (const orb of this.xpOrbs) {
            if (!orb.active) continue;

            const collected = orb.updateOrb(deltaSeconds, this.player.x, this.player.y, this.magnetRadius);
            if (collected) {
                this.gainXP(orb.value);
                this.createXPCollectEffect(orb.x, orb.y);
                orb.destroy();
            }
        }
        this.xpOrbs = this.xpOrbs.filter((orb) => orb.active);
    }

    updateCoins(deltaSeconds) {
        for (const coin of this.coins) {
            if (!coin.active) continue;

            const collected = coin.updateCoin(
                deltaSeconds,
                this.player.x,
                this.player.y,
                this.magnetRadius * 0.95
            );

            if (collected) {
                this.sessionCoins += coin.value;
                this.totalCoins += coin.value;
                this.updateQuestProgress("coins", coin.value);
                this.saveData();
                this.audio?.sfx("coin");
                this.createCoinCollectEffect(coin.x, coin.y, coin.value);
                coin.destroy();
            }
        }

        this.coins = this.coins.filter((coin) => coin.active);
    }

    gainXP(amount) {
        this.currentXP += Math.max(1, Math.floor(amount * this.xpGainMultiplier));

        while (this.currentXP >= this.requiredXP) {
            this.currentXP -= this.requiredXP;
            this.level += 1;
            this.requiredXP = Math.floor(this.requiredXP * 1.28 + 25);
            this.audio?.sfx("level");
            this.showUpgradeChoices();
        }
    }

    showUpgradeChoices() {
        if (this.isChoosingUpgrade) return;

        this.isChoosingUpgrade = true;
        this.input.setDefaultCursor("default");

        const overlay = [];
        const shade = setFixedUI(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.72), 500);
        const title = setFixedUI(this.add.text(GAME_WIDTH / 2, 158, `升級！等級 ${this.level}`, {
            fontSize: "54px",
            color: "#ffffff",
            fontStyle: "bold"
        }).setOrigin(0.5), 501);
        const subtitle = setFixedUI(this.add.text(GAME_WIDTH / 2, 224, "選擇一項強化", {
            fontSize: "28px",
            color: "#cfd8dc"
        }).setOrigin(0.5), 501);

        overlay.push(shade, title, subtitle);

        const choices = this.rollUpgradeChoices();
        const cardWidth = 420;
        const cardHeight = 380;
        const startX = GAME_WIDTH / 2 - 470;
        const y = 535;
        const gap = 470;

        for (let i = 0; i < choices.length; i++) {
            const choice = choices[i];
            const cardX = startX + i * gap;

            const card = setFixedUI(this.add.rectangle(cardX, y, cardWidth, cardHeight, 0x263238, 0.97), 501);
            card.setStrokeStyle(4, choice.color);

            const icon = setFixedUI(this.add.circle(cardX, y - 128, 42, choice.color, 1), 502);
            icon.setStrokeStyle(4, 0xffffff);

            const nameText = setFixedUI(this.add.text(cardX, y - 50, wrapCjkText(choice.name, 8), {
                fontSize: "28px",
                color: "#ffffff",
                fontStyle: "bold",
                align: "center",
                wordWrap: { width: 330, useAdvancedWrap: true }
            }).setOrigin(0.5), 502);
            nameText.setWordWrapWidth(330, true);

            const descText = setFixedUI(this.add.text(cardX, y + 36, wrapCjkText(choice.description, 13), {
                fontSize: "18px",
                color: "#cfd8dc",
                align: "center",
                lineSpacing: 8,
                wordWrap: { width: 340, useAdvancedWrap: true }
            }).setOrigin(0.5), 502);
            descText.setWordWrapWidth(340, true);

            const hintText = setFixedUI(this.add.text(cardX, y + 150, "點擊選擇", {
                fontSize: "20px",
                color: "#90caf9"
            }).setOrigin(0.5), 502);

            card.setInteractive({ useHandCursor: true });

            card.on("pointerover", () => {
                card.setFillStyle(0x37474f, 1);
                card.setScale(1.035);
            });

            card.on("pointerout", () => {
                card.setFillStyle(0x263238, 0.97);
                card.setScale(1);
            });

            card.on("pointerdown", () => {
                this.applyUpgrade(choice);
            });

            overlay.push(card, icon, nameText, descText, hintText);
        }

        this.upgradeOverlayObjects = overlay;
    }

    rollUpgradeChoices() {
        const pool = [
            {
                id: "damage",
                name: "火力強化",
                description: "主武器傷害 +6",
                color: 0xff7043,
                apply: () => { this.weaponDamage += 6; }
            },
            {
                id: "fire_rate",
                name: "快速射擊",
                description: "主武器射速提升",
                color: 0xffca28,
                apply: () => { this.fireInterval = Math.max(0.045, this.fireInterval * 0.88); }
            },
            {
                id: "speed",
                name: "戰術靴",
                description: "移動速度 +32",
                color: 0x66bb6a,
                apply: () => { this.playerSpeed += 32; }
            },
            {
                id: "health",
                name: "急救包",
                description: "最大生命 +25，並回復 35 生命",
                color: 0xef5350,
                apply: () => {
                    this.playerMaxHealth += 25;
                    this.playerHealth = Math.min(this.playerMaxHealth, this.playerHealth + 35);
                }
            },
            {
                id: "magnet",
                name: "磁力背包",
                description: "經驗球吸取範圍 +70",
                color: 0x4fc3f7,
                apply: () => { this.magnetRadius += 70; }
            },
            {
                id: "bullet_speed",
                name: "高速彈",
                description: "子彈速度 +160",
                color: 0xb0bec5,
                apply: () => {
                    this.bulletSpeed += 160;
                }
            },
            {
                id: "companion",
                name: "招募隊友",
                description: "獲得一名自動射擊的藍色隊友。如果已有隊友，則強化所有隊友。",
                color: 0x42a5f5,
                apply: () => { this.addOrUpgradeCompanion(); }
            }
        ];

        const choices = [];
        const forceCompanion = this.level === 2 || this.companions.length === 0;
        if (forceCompanion) {
            choices.push(pool.find((item) => item.id === "companion"));
        }

        const shuffled = Phaser.Utils.Array.Shuffle(pool.slice());
        for (const item of shuffled) {
            if (choices.length >= 3) break;
            if (!choices.some((choice) => choice.id === item.id)) {
                choices.push(item);
            }
        }

        return choices.slice(0, 3);
    }

    applyUpgrade(choice) {
        choice.apply();
        this.createUpgradeToast(choice.name);

        for (const obj of this.upgradeOverlayObjects) {
            if (obj && obj.destroy) obj.destroy();
        }
        this.upgradeOverlayObjects = [];

        this.isChoosingUpgrade = false;
        this.input.setDefaultCursor("none");
    }

    addOrUpgradeCompanion() {
        if (this.companions.length < 5) {
            const companion = new Companion(this, this.companions.length);
            const power = Number(this.profileData?.upgrades?.companionPowerLevel) || 0;
            if (power > 0) {
                companion.damage += power * 3;
                companion.range += power * 35;
                companion.fireInterval = Math.max(0.18, companion.fireInterval - power * 0.025);
            }
            this.companions.push(companion);

            this.tweens.add({
                targets: companion,
                scaleX: 1.35,
                scaleY: 1.35,
                duration: 180,
                yoyo: true
            });
        } else {
            for (const companion of this.companions) {
                companion.upgrade();
            }
        }
    }

    createUpgradeToast(text) {
        const toast = setFixedUI(this.add.text(GAME_WIDTH / 2, 130, `獲得強化：${text}`, {
            fontSize: "32px",
            color: "#ffffff",
            backgroundColor: "#263238",
            padding: { x: 22, y: 12 }
        }).setOrigin(0.5), 450);

        this.tweens.add({
            targets: toast,
            y: 92,
            alpha: 0,
            duration: 1100,
            ease: "Cubic.easeOut",
            onComplete: () => toast.destroy()
        });
    }

    spawnXPOrb(x, y, value) {
        const parts = value >= 20 ? 2 : 1;
        const splitValue = Math.ceil(value / parts);

        for (let i = 0; i < parts; i++) {
            const offsetX = Phaser.Math.Between(-18, 18);
            const offsetY = Phaser.Math.Between(-18, 18);
            const orb = new XPOrb(this, x + offsetX, y + offsetY, splitValue);
            this.xpOrbs.push(orb);
        }
    }

    spawnCoins(x, y, value) {
        const coinCount = Phaser.Math.Clamp(value, 1, 8);

        for (let i = 0; i < coinCount; i++) {
            const offsetX = Phaser.Math.Between(-24, 24);
            const offsetY = Phaser.Math.Between(-24, 24);
            const coin = new Coin(this, x + offsetX, y + offsetY, 1);
            this.coins.push(coin);
        }
    }

    getCoinDropValue(enemy, xpValue) {
        let base = 1 + Math.floor(xpValue / 12);

        if (enemy.enemyType === "Fast Zombie") base += 1;
        if (enemy.enemyType === "Tank Zombie") base += 3;
        if (enemy.enemyType === "Boss Brute" || enemy.isBoss) base += 25;

        const difficulty = DIFFICULTY_LIBRARY[this.selectedDifficultyId] || DIFFICULTY_LIBRARY.normal;
        base = Math.floor(base * difficulty.coinGain * this.coinGainMultiplier);

        return Phaser.Math.Clamp(base + Phaser.Math.Between(0, 2), 1, enemy.isBoss ? 80 : 14);
    }

    checkBulletEnemyCollisions() {
        for (const bullet of this.bullets) {
            if (!bullet.active) continue;

            for (const enemy of this.enemies) {
                if (!enemy.active) continue;

                const hitDistance = bullet.radius + enemy.radius;
                if (distanceBetween(bullet.x, bullet.y, enemy.x, enemy.y) <= hitDistance) {
                    bullet.destroy();

                    const fakeEnemy = {
                        x: enemy.x,
                        y: enemy.y,
                        xpValue: enemy.xpValue,
                        isBoss: enemy.isBoss,
                        isElite: enemy.isElite,
                        enemyType: enemy.enemyType,
                        active: true,
                        destroy: () => {}
                    };

                    const killed = enemy.takeDamage(bullet.damage);

                    if (killed) {
                        this.killEnemyWithRewards(fakeEnemy);
                    }
                    break;
                }
            }
        }

        this.bullets = this.bullets.filter((bullet) => bullet.active);
        this.enemies = this.enemies.filter((enemy) => enemy.active);
    }

    checkBulletObstacleCollisions() {
        for (const bullet of this.bullets) {
            if (!bullet.active) continue;

            for (const obstacle of this.obstacles) {
                if (pointInsideRect(bullet.x, bullet.y, obstacle.bounds)) {
                    this.createSparkEffect(bullet.x, bullet.y);
                    bullet.destroy();
                    break;
                }
            }
        }

        this.bullets = this.bullets.filter((bullet) => bullet.active);
    }

    checkPlayerEnemyCollisions() {
        if (this.playerInvincibleTimer > 0) return;

        for (const enemy of this.enemies) {
            if (!enemy.active) continue;

            const hitDistance = this.playerRadius + enemy.radius;
            if (distanceBetween(this.player.x, this.player.y, enemy.x, enemy.y) <= hitDistance) {
                const finalDamage = Math.max(1, Math.floor(enemy.damage * (1 - this.damageReduction)));
                this.playerHealth -= finalDamage;
                this.playerHealth = Math.max(0, this.playerHealth);
                this.playerInvincibleTimer = 0.45;

                this.cameras.main.shake(90, 0.006);
                this.flashPlayer();
                this.audio?.sfx("hurt");

                if (this.playerHealth <= 0) {
                    this.gameOver();
                }
                break;
            }
        }
    }

    findNearestEnemy(x, y, range) {
        let nearest = null;
        let nearestDistance = range;

        for (const enemy of this.enemies) {
            if (!enemy.active) continue;
            const dist = distanceBetween(x, y, enemy.x, enemy.y);
            if (dist < nearestDistance) {
                nearestDistance = dist;
                nearest = enemy;
            }
        }

        return nearest;
    }

    flashPlayer() {
        this.tweens.add({
            targets: [this.playerBody, this.playerHead],
            alpha: 0.25,
            duration: 60,
            yoyo: true,
            repeat: 2,
            onComplete: () => {
                this.playerBody.alpha = 1;
                this.playerHead.alpha = 1;
            }
        });
    }

    createKillEffect(x, y) {
        const effect = this.add.circle(x, y, 12, 0xef5350, 0.9);
        effect.setDepth(50);

        this.tweens.add({
            targets: effect,
            scaleX: 4,
            scaleY: 4,
            alpha: 0,
            duration: 180,
            onComplete: () => effect.destroy()
        });
    }

    createSparkEffect(x, y) {
        const spark = this.add.circle(x, y, 5, 0xfff176, 1);
        spark.setDepth(60);

        this.tweens.add({
            targets: spark,
            scaleX: 3,
            scaleY: 3,
            alpha: 0,
            duration: 120,
            onComplete: () => spark.destroy()
        });
    }

    createXPCollectEffect(x, y) {
        const text = this.add.text(x, y - 18, "+XP", {
            fontSize: "18px",
            color: "#4fc3f7",
            fontStyle: "bold"
        }).setOrigin(0.5).setDepth(80);

        this.tweens.add({
            targets: text,
            y: y - 54,
            alpha: 0,
            duration: 480,
            onComplete: () => text.destroy()
        });
    }

    createCoinCollectEffect(x, y, value) {
        const text = this.add.text(x, y - 18, `+${value} 金幣`, {
            fontSize: "18px",
            color: "#ffd54f",
            fontStyle: "bold"
        }).setOrigin(0.5).setDepth(85);

        this.tweens.add({
            targets: text,
            y: y - 58,
            alpha: 0,
            duration: 520,
            onComplete: () => text.destroy()
        });
    }

    gameOver() {
        if (this.isGameOver) {
            return;
        }

        this.isGameOver = true;
        this.audio?.sfx("hurt");
        this.saveData();
        this.input.setDefaultCursor("default");

        const panel = setFixedUI(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 840, 430, 0x000000, 0.82), 600);
        panel.setStrokeStyle(4, 0xef5350, 0.65);

        const title = setFixedUI(this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 150, "GAME OVER", {
            fontSize: "76px",
            color: "#ef5350",
            fontStyle: "bold"
        }).setOrigin(0.5), 601);

        const line1 = setFixedUI(this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 58, `生存：${this.formatSurvivalTime(this.survivalTime)}｜等級：${this.level}｜難度：${(DIFFICULTY_LIBRARY[this.selectedDifficultyId] || DIFFICULTY_LIBRARY.normal).name}`, {
            fontSize: "28px",
            color: "#ffffff"
        }).setOrigin(0.5), 601);

        const line2 = setFixedUI(this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 12, `擊殺：${this.killCount}｜波次：${this.wave}｜任務：${this.questCompletedCount}｜砲臺：${this.turrets.length}`, {
            fontSize: "28px",
            color: "#ffffff"
        }).setOrigin(0.5), 601);

        const line3 = setFixedUI(this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 38, `本局金幣：${this.sessionCoins}｜總金幣：${this.totalCoins}｜最高生存：${this.formatSurvivalTime(this.bestSurvival || 0)}`, {
            fontSize: "25px",
            color: "#ffd54f"
        }).setOrigin(0.5), 601);

        const button = setFixedUI(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 128, 360, 78, 0x2e7d32, 1), 602);
        button.setStrokeStyle(4, 0xc8e6c9);
        button.setInteractive({ useHandCursor: true });

        const buttonText = setFixedUI(this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 128, "返回商店 / 重新開始", {
            fontSize: "34px",
            color: "#ffffff",
            fontStyle: "bold"
        }).setOrigin(0.5), 603);

        const restart = () => {
            this.scene.restart();
        };

        button.on("pointerover", () => button.setFillStyle(0x43a047, 1));
        button.on("pointerout", () => button.setFillStyle(0x2e7d32, 1));
        button.on("pointerdown", restart);
        buttonText.setInteractive({ useHandCursor: true });
        buttonText.on("pointerdown", restart);

        this.gameOverObjects = [panel, title, line1, line2, line3, button, buttonText];
    }

    updateCrosshair() {
        const pointer = this.input.activePointer;
        this.crosshair.clear();
        this.crosshair.lineStyle(2, 0xffffff, 0.95);

        const x = pointer.worldX;
        const y = pointer.worldY;

        this.crosshair.strokeCircle(x, y, 14);
        this.crosshair.lineBetween(x - 24, y, x - 8, y);
        this.crosshair.lineBetween(x + 8, y, x + 24, y);
        this.crosshair.lineBetween(x, y - 24, x, y - 8);
        this.crosshair.lineBetween(x, y + 8, x, y + 24);
    }

    updateMinimap() {
        if (!this.minimapGraphics || this.minimapGraphics.active === false) return;

        const g = this.minimapGraphics;
        g.clear();

        const mapX = 362;
        const mapY = 378;
        const mapW = 132;
        const mapH = 132;

        g.fillStyle(0x071820, 0.78);
        g.fillRoundedRect(mapX, mapY, mapW, mapH, 8);
        g.lineStyle(2, 0x4fc3f7, 0.45);
        g.strokeRoundedRect(mapX, mapY, mapW, mapH, 8);

        const scaleX = mapW / WORLD_WIDTH;
        const scaleY = mapH / WORLD_HEIGHT;

        const px = mapX + this.player.x * scaleX;
        const py = mapY + this.player.y * scaleY;

        g.fillStyle(0x81c784, 1);
        g.fillCircle(px, py, 4);

        for (const zone of this.hazardZones) {
            const zx = mapX + zone.x * scaleX;
            const zy = mapY + zone.y * scaleY;
            g.lineStyle(1, 0xff1744, 0.55);
            g.strokeCircle(zx, zy, Math.max(4, zone.radius * scaleX));
        }

        for (const zone of this.captureZones) {
            const zx = mapX + zone.x * scaleX;
            const zy = mapY + zone.y * scaleY;
            g.lineStyle(2, 0xffd54f, 0.8);
            g.strokeCircle(zx, zy, Math.max(4, zone.radius * scaleX));
        }

        const radarRange = this.radarRange;
        for (const enemy of this.enemies) {
            if (!enemy.active) continue;
            if (distanceBetween(this.player.x, this.player.y, enemy.x, enemy.y) > radarRange) continue;
            const ex = mapX + enemy.x * scaleX;
            const ey = mapY + enemy.y * scaleY;
            g.fillStyle(enemy.isBoss ? 0xff1744 : enemy.isElite ? 0xffd54f : 0xef5350, enemy.isBoss ? 1 : 0.82);
            g.fillCircle(ex, ey, enemy.isBoss ? 4 : 2.2);
        }

        for (const crate of this.supplyCrates) {
            if (!crate.active) continue;
            const cx = mapX + crate.x * scaleX;
            const cy = mapY + crate.y * scaleY;
            g.fillStyle(0xffb74d, 1);
            g.fillRect(cx - 2, cy - 2, 4, 4);
        }

        for (const turret of this.turrets) {
            if (!turret.active) continue;
            const tx = mapX + turret.x * scaleX;
            const ty = mapY + turret.y * scaleY;
            g.fillStyle(0x4fc3f7, 1);
            g.fillCircle(tx, ty, 2.8);
        }
    }

    safeSetText(target, text) {
        if (target && target.active !== false && target.setText) {
            target.setText(text);
        }
    }

    safeArray(value) {
        return Array.isArray(value) ? value : [];
    }

    getEnemyCap() {
        const difficulty = DIFFICULTY_LIBRARY[this.selectedDifficultyId] || DIFFICULTY_LIBRARY.normal;
        if (difficulty.id === "nightmare") return MAX_ENEMIES + 20;
        if (difficulty.id === "hard") return MAX_ENEMIES + 10;
        if (difficulty.id === "easy") return MAX_ENEMIES - 25;
        return MAX_ENEMIES;
    }

    updateHUD() {
        const displayName = this.isAuthenticated ? shortenText(this.profileName, 14) : "未登入";
        const playerX = this.player ? Math.floor(this.player.x) : 0;
        const playerY = this.player ? Math.floor(this.player.y) : 0;
        const character = CHARACTER_LIBRARY[this.selectedCharacterId] || CHARACTER_LIBRARY.rookie;
        const difficulty = DIFFICULTY_LIBRARY[this.selectedDifficultyId] || DIFFICULTY_LIBRARY.normal;

        this.safeSetText(this.weaponText, `角色：${character.name}｜武器：${this.weaponName}`);
        this.safeSetText(this.ammoText, `${this.autoFireEnabled ? "自動射擊" : "手動射擊"}｜彈藥無限｜彈速 ${this.bulletSpeed}`);
        this.safeSetText(this.healthText, `生命：${this.playerHealth} / ${this.playerMaxHealth}`);
        this.safeSetText(this.levelText, `等級：${this.level}｜經驗：${this.currentXP} / ${this.requiredXP}`);

        const xpRatio = Phaser.Math.Clamp(this.currentXP / this.requiredXP, 0, 1);
        if (this.xpBarFill) {
            this.xpBarFill.width = 424 * xpRatio;
        }

        this.safeSetText(this.accountText, `帳號：${displayName}`);
        this.safeSetText(this.coinText, formatStatLine([
            `本局金幣 ${this.sessionCoins}`,
            `總金幣 ${this.totalCoins}`
        ]));

        this.safeSetText(this.pointsText, formatStatLine([
            `點數 ${this.sessionPoints}`,
            `砲臺費用 ${this.turretCost}`,
            `砲臺 ${this.safeArray(this.turrets).length}`
        ]));

        this.safeSetText(this.killText, formatStatLine([
            `生存 ${this.formatSurvivalTime(this.survivalTime)}`,
            `擊殺 ${this.killCount}`,
            `波次 ${this.wave}`
        ]));

        this.safeSetText(this.statusText, formatStatLine([
            `傷害 ${this.weaponDamage}`,
            `射速 ${(1 / this.fireInterval).toFixed(1)} /秒`,
            `吸取 ${this.magnetRadius}`,
            `減傷 ${Math.floor(this.damageReduction * 100)}%`
        ]));

        this.safeSetText(this.difficultyText, formatStatLine([
            `難度 ${difficulty.name}`,
            `Boss ${Math.max(0, Math.ceil((difficulty.bossInterval || 45) - this.bossTimer))}秒`,
            `場上 ${this.safeArray(this.enemies).length}`,
            `隊友 ${this.safeArray(this.companions).length}`
        ]));

        this.safeSetText(this.skillText, formatStatLine([
            `1雷 ${this.grenadeCooldown <= 0 ? "OK" : this.grenadeCooldown.toFixed(1)}`,
            `2補 ${this.medkitCooldown <= 0 ? "OK" : this.medkitCooldown.toFixed(1)}`,
            `3EMP ${this.empCooldown <= 0 ? "OK" : this.empCooldown.toFixed(1)}`
        ]));

        if (this.activeQuest) {
            this.safeSetText(this.questText, `任務：${this.activeQuest.title}\n進度 ${this.activeQuest.progress}/${this.activeQuest.target}｜獎勵 點數${this.activeQuest.rewardPoints} 金幣${this.activeQuest.rewardCoins}`);
        } else {
            this.safeSetText(this.questText, "任務：準備中");
        }

        this.safeSetText(this.eventText, formatStatLine([
            `事件：${this.currentRunEvent}`,
            `下一次 ${Math.max(0, Math.ceil(this.nextRunEventIn))}秒`,
            `佔領 ${this.captureCompletedCount}`
        ]));

        this.safeSetText(this.mapText, formatStatLine([
            `位置 (${playerX}, ${playerY})`,
            `地圖 ${WORLD_WIDTH} × ${WORLD_HEIGHT}`
        ]));

        this.safeSetText(this.fpsText, `FPS ${Math.round(this.game.loop.actualFps)}`);
    }
}

const config = {
    type: Phaser.AUTO,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: "#203229",
    parent: "app",
    scene: [GameScene],
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH
    }
};

new Phaser.Game(config);
