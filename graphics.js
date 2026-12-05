// Browser-independent graphics rules; keep texture detail separate from render scale.
export function qualityProfile(mode = 'AUTO', device = {}) {
    const touch = device.touch === true;
    const constrained = (device.cores ?? 8) <= 4 || (device.memory ?? 8) <= 2;
    const tier = mode === 'AUTO' ? (touch || constrained ? 'MEDIUM' : 'HIGH') : mode;
    const profiles = {
        LOW: { textureSize: 512, pixelRatio: 1, shadowSize: 512, shadows: false, anisotropy: 4 },
        MEDIUM: { textureSize: 1024, pixelRatio: 1.25, shadowSize: 512, shadows: false, anisotropy: 4 },
        HIGH: { textureSize: 2048, pixelRatio: 1.5, shadowSize: 1024, shadows: true, anisotropy: 8 },
    };
    return profiles[tier] ?? profiles.MEDIUM;
}

export function adaptResolution(scale, frameMs) {
    if (frameMs > 28) return Math.max(0.65, scale - 0.1);
    if (frameMs < 19) return Math.min(1, scale + 0.05);
    return scale;
}

export function configureFirstPersonAvatar(avatar) {
    // Only the local body is hidden. Other players and monsters keep their shadows.
    avatar.visible = false;
    avatar.traverse(object => { if (object.isMesh) object.castShadow = false; });
}
