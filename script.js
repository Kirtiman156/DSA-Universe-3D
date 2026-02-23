// === Global State & Configuration ===
const CONFIG = {
    colors: {
        background: 0x0a0a1a,
        platform: 0x1a1a2e,
        platformEmissive: 0x3b82f6,
        grid: 0x16213e,
        stackItem: 0x8b5cf6,
        queueItem: 0x06b6d4,
        treeNode: 0xf59e0b,
        highlight: 0x22d3ee,
        glow: 0x60a5fa,
        // Sorting colors
        sortingBar: 0x8b5cf6,
        sortingCompare: 0xfacc15,
        sortingSwap: 0xf97316,
        sortingSorted: 0x10b981
    },
    animDuration: 0.5,
    maxSize: 8,
    sortingArraySize: 8,
    sortingSpeed: 1
};

let state = {
    mode: 'stack',
    stack: [],
    queue: [],
    tree: null,
    isAnimating: false,
    opsCount: 0,
    // Sorting state
    sortingArray: [],
    sortingBars: [],
    sortingStats: { comparisons: 0, swaps: 0 },
    sortingPaused: false,
    sortingInProgress: false
};

// Database simulation
const mockDatabase = {
    get users() { return JSON.parse(localStorage.getItem('dsv_users') || '[]'); },
    set users(value) { localStorage.setItem('dsv_users', JSON.stringify(value)); },
    get sessions() { return JSON.parse(localStorage.getItem('dsv_sessions') || '[]'); },
    set sessions(value) { localStorage.setItem('dsv_sessions', JSON.stringify(value)); },
    get activities() { return JSON.parse(localStorage.getItem('dsv_activities') || '[]'); },
    set activities(value) { localStorage.setItem('dsv_activities', JSON.stringify(value)); }
};

// === Three.js Globals ===
let scene, camera, renderer, animationId, controls;
let platformGroup, particleSystem, stackContainer, queueConveyor, treeContainer, sortingContainer;
let glowLights = [];

// === Sound Engine ===
const SoundEngine = {
    audioContext: null,
    enabled: true,

    init() {
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {
            console.warn('Web Audio not supported');
            this.enabled = false;
        }
    },

    resume() {
        if (this.audioContext && this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }
    },

    // Generate a simple synth sound
    playTone(frequency, duration, type = 'sine', volume = 0.3) {
        if (!this.enabled || !this.audioContext) return;
        this.resume();

        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);

        oscillator.frequency.value = frequency;
        oscillator.type = type;

        gainNode.gain.setValueAtTime(volume, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + duration);

        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + duration);
    },

    // Predefined sounds
    push() {
        this.playTone(523.25, 0.15, 'sine', 0.2);  // C5
        setTimeout(() => this.playTone(659.25, 0.2, 'sine', 0.15), 80); // E5
    },

    pop() {
        this.playTone(659.25, 0.1, 'triangle', 0.2);  // E5
        setTimeout(() => this.playTone(392, 0.2, 'triangle', 0.15), 60); // G4
    },

    enqueue() {
        this.playTone(440, 0.1, 'square', 0.1);  // A4
        setTimeout(() => this.playTone(554.37, 0.15, 'square', 0.08), 100); // C#5
    },

    dequeue() {
        this.playTone(554.37, 0.1, 'sawtooth', 0.1);
        setTimeout(() => this.playTone(349.23, 0.2, 'sawtooth', 0.08), 80); // F4
    },

    error() {
        this.playTone(150, 0.3, 'square', 0.2);
    },

    success() {
        this.playTone(523.25, 0.1, 'sine', 0.15);
        setTimeout(() => this.playTone(659.25, 0.1, 'sine', 0.15), 100);
        setTimeout(() => this.playTone(783.99, 0.2, 'sine', 0.12), 200);
    },

    // Sorting sounds
    compare() {
        this.playTone(440, 0.08, 'sine', 0.15);
    },

    swap() {
        this.playTone(330, 0.1, 'triangle', 0.2);
        setTimeout(() => this.playTone(415, 0.15, 'triangle', 0.15), 50);
    },

    sorted() {
        this.playTone(523.25, 0.15, 'sine', 0.2);
        setTimeout(() => this.playTone(659.25, 0.15, 'sine', 0.2), 100);
        setTimeout(() => this.playTone(783.99, 0.25, 'sine', 0.18), 200);
    }
};

// Initialize on load
document.addEventListener('DOMContentLoaded', () => {
    initializeDatabase();
    document.getElementById('loading')?.classList.remove('active');

    document.getElementById('guestBtn')?.addEventListener('click', () => {
        loginUser({ name: 'Guest Explorer', email: 'guest@dsa.universe' });
    });

    document.getElementById('showRegister')?.addEventListener('click', () => {
        document.getElementById('loginForm').style.display = 'none';
        document.getElementById('registerForm').style.display = 'block';
    });

    document.getElementById('showLogin')?.addEventListener('click', () => {
        document.getElementById('loginForm').style.display = 'block';
        document.getElementById('registerForm').style.display = 'none';
    });
});

// === Auth Logic ===
function initializeDatabase() {
    if (mockDatabase.users.length === 0) {
        mockDatabase.users = [{ id: 'default', name: 'Test User', email: 'test@example.com', password: '123' }];
    }
}

document.getElementById('loginForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    // Find user in database or extract name from email
    const existingUser = mockDatabase.users.find(u => u.email === email);
    const name = existingUser ? existingUser.name : email.split('@')[0];
    loginUser({ name: name, email: email });
});

function loginUser(user) {
    document.getElementById('loginContainer').style.display = 'none';
    document.getElementById('visualizerContainer').style.display = 'flex';
    document.getElementById('userInfo').textContent = `Welcome, ${user.name}`;
    initThreeScene();
    updateUI();
}

function logout() { location.reload(); }

// === 3D Scene Setup ===
function initThreeScene() {
    const container = document.getElementById('canvas-container');

    scene = new THREE.Scene();
    scene.background = new THREE.Color(CONFIG.colors.background);
    scene.fog = new THREE.FogExp2(CONFIG.colors.background, 0.015);

    camera = new THREE.PerspectiveCamera(60, container.clientWidth / container.clientHeight, 0.1, 1000);
    camera.position.set(0, 12, 25);
    camera.lookAt(0, 4, 0);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Mouse Controls - Drag to rotate, scroll to zoom
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 10;
    controls.maxDistance = 50;
    controls.maxPolarAngle = Math.PI / 2 + 0.3; // Limit looking from below
    controls.target.set(0, 4, 0);
    controls.update();

    // Initialize Sound Engine
    SoundEngine.init();

    setupLighting();
    createEnvironment();
    createStackContainer();
    createQueueConveyor();
    createTreeContainer();
    createSortingContainer();

    window.addEventListener('resize', onWindowResize);
    animate();
}

function setupLighting() {
    const ambientLight = new THREE.AmbientLight(0x404060, 0.4);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.6);
    dirLight.position.set(5, 20, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    scene.add(dirLight);

    // Dynamic colored lights
    const colors = [0x3b82f6, 0x8b5cf6, 0x06b6d4];
    colors.forEach((color, i) => {
        const light = new THREE.PointLight(color, 0.8, 30);
        light.position.set(Math.cos(i * 2.1) * 12, 8, Math.sin(i * 2.1) * 12);
        scene.add(light);
        glowLights.push(light);
    });
}

function createEnvironment() {
    // Hexagonal platform
    const shape = new THREE.Shape();
    const sides = 6, radius = 15;
    for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
    }
    shape.closePath();

    const extrudeSettings = { depth: 0.5, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 3 };
    const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
    geometry.rotateX(-Math.PI / 2);

    const material = new THREE.MeshStandardMaterial({
        color: CONFIG.colors.platform,
        metalness: 0.7,
        roughness: 0.3,
        emissive: 0x1a1a2e,
        emissiveIntensity: 0.2
    });
    const platform = new THREE.Mesh(geometry, material);
    platform.position.y = -0.5;
    platform.receiveShadow = true;
    scene.add(platform);

    // Glowing edge ring
    const ringGeo = new THREE.TorusGeometry(15, 0.15, 16, 6);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.8 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0;
    scene.add(ring);

    // Floating particles
    const particlesGeo = new THREE.BufferGeometry();
    const particleCount = 300;
    const posArray = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount * 3; i++) {
        posArray[i] = (Math.random() - 0.5) * 60;
    }
    particlesGeo.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
    const particlesMat = new THREE.PointsMaterial({
        size: 0.08,
        color: 0x64748b,
        transparent: true,
        opacity: 0.6
    });
    particleSystem = new THREE.Points(particlesGeo, particlesMat);
    scene.add(particleSystem);
}

// Stack Container - Transparent Cylinder
function createStackContainer() {
    stackContainer = new THREE.Group();

    // Glass cylinder
    const cylinderGeo = new THREE.CylinderGeometry(2.5, 2.5, 18, 32, 1, true);
    const cylinderMat = new THREE.MeshPhysicalMaterial({
        color: 0x8b5cf6,
        transparent: true,
        opacity: 0.15,
        roughness: 0.1,
        metalness: 0.1,
        side: THREE.DoubleSide
    });
    const cylinder = new THREE.Mesh(cylinderGeo, cylinderMat);
    cylinder.position.y = 9;
    stackContainer.add(cylinder);

    // Base platform
    const baseGeo = new THREE.CylinderGeometry(2.8, 3, 0.3, 32);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x4c1d95, metalness: 0.8, roughness: 0.2 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0;
    base.receiveShadow = true;
    stackContainer.add(base);

    // Glowing ring at top
    const topRingGeo = new THREE.TorusGeometry(2.5, 0.1, 16, 32);
    const topRingMat = new THREE.MeshBasicMaterial({ color: 0xa78bfa });
    const topRing = new THREE.Mesh(topRingGeo, topRingMat);
    topRing.rotation.x = Math.PI / 2;
    topRing.position.y = 18;
    stackContainer.add(topRing);

    stackContainer.position.set(-6, 0, 0);
    scene.add(stackContainer);
}

// Queue Conveyor Belt
function createQueueConveyor() {
    queueConveyor = new THREE.Group();

    // Conveyor base
    const beltLength = 22;
    const beltGeo = new THREE.BoxGeometry(beltLength, 0.3, 3);
    const beltMat = new THREE.MeshStandardMaterial({
        color: 0x0e7490,
        metalness: 0.6,
        roughness: 0.4,
        emissive: 0x0e7490,
        emissiveIntensity: 0.1
    });
    const belt = new THREE.Mesh(beltGeo, beltMat);
    belt.position.y = 0.15;
    belt.receiveShadow = true;
    queueConveyor.add(belt);

    // Side rails
    [-1.6, 1.6].forEach(z => {
        const railGeo = new THREE.BoxGeometry(beltLength, 0.5, 0.15);
        const railMat = new THREE.MeshStandardMaterial({ color: 0x155e75, metalness: 0.8, roughness: 0.2 });
        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(0, 0.55, z);
        queueConveyor.add(rail);
    });

    // Directional arrows on belt
    for (let i = -4; i <= 4; i++) {
        const arrowGeo = new THREE.ConeGeometry(0.3, 0.6, 3);
        const arrowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.7 });
        const arrow = new THREE.Mesh(arrowGeo, arrowMat);
        arrow.rotation.z = -Math.PI / 2;
        arrow.position.set(i * 2.5, 0.35, 0);
        queueConveyor.add(arrow);
    }

    // Entry/Exit portals
    const portalGeo = new THREE.TorusGeometry(1.8, 0.15, 16, 32);
    const entryPortal = new THREE.Mesh(portalGeo, new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    entryPortal.position.set(beltLength / 2 + 0.5, 1.5, 0);
    entryPortal.rotation.y = Math.PI / 2;
    queueConveyor.add(entryPortal);

    const exitPortal = new THREE.Mesh(portalGeo.clone(), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
    exitPortal.position.set(-beltLength / 2 - 0.5, 1.5, 0);
    exitPortal.rotation.y = Math.PI / 2;
    queueConveyor.add(exitPortal);

    queueConveyor.position.set(0, 0, 0);
    queueConveyor.visible = false;
    scene.add(queueConveyor);
}

function onWindowResize() {
    const container = document.getElementById('canvas-container');
    if (!container) return;
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
}

function animate() {
    animationId = requestAnimationFrame(animate);
    const time = Date.now() * 0.001;

    // Animate particles
    if (particleSystem) {
        particleSystem.rotation.y = time * 0.03;
        particleSystem.position.y = Math.sin(time * 0.3) * 1.5;
    }

    // Animate glow lights
    glowLights.forEach((light, i) => {
        light.position.x = Math.cos(time * 0.3 + i * 2.1) * 12;
        light.position.z = Math.sin(time * 0.3 + i * 2.1) * 12;
        light.intensity = 0.6 + Math.sin(time * 2 + i) * 0.3;
    });

    // Subtle hover animation for stack items
    state.stack.forEach((item, idx) => {
        if (item.mesh) {
            item.mesh.position.y = item.baseY + Math.sin(time * 2 + idx * 0.5) * 0.05;
            item.mesh.rotation.y = Math.sin(time * 0.5 + idx) * 0.1;
        }
    });

    // Subtle hover for queue items
    state.queue.forEach((item, idx) => {
        if (item.mesh) {
            item.mesh.position.y = 1.5 + Math.sin(time * 2 + idx * 0.5) * 0.08;
        }
    });

    // Update controls for smooth damping
    if (controls) controls.update();

    renderer.render(scene, camera);
}

// === Visualization Logic ===

// Helper function for rounded rectangles (cross-browser compatible)
function drawRoundedRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

function createTextTexture(text, bgColor = 'rgba(0,0,0,0.7)') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // Clear canvas
    ctx.clearRect(0, 0, 256, 256);

    // Draw rounded background
    ctx.fillStyle = bgColor;
    drawRoundedRect(ctx, 20, 20, 216, 216, 30);
    ctx.fill();

    // Draw text with shadow for better visibility
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 2;

    ctx.font = 'bold 100px Arial';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text).substring(0, 3), 128, 128);

    // Reset shadow
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
}

function createStackBlock(value) {
    const group = new THREE.Group();

    // Create texture for this block
    const textTexture = createTextTexture(value);

    // Create materials array - text on front, solid color on other sides
    const frontMaterial = new THREE.MeshBasicMaterial({
        map: textTexture,
        transparent: false
    });

    const sideMaterial = new THREE.MeshStandardMaterial({
        color: CONFIG.colors.stackItem,
        roughness: 0.3,
        metalness: 0.2,
        emissive: CONFIG.colors.stackItem,
        emissiveIntensity: 0.15
    });

    // Box with 6 faces: right, left, top, bottom, front, back
    const materials = [
        sideMaterial,   // right
        sideMaterial,   // left
        sideMaterial,   // top
        sideMaterial,   // bottom
        frontMaterial,  // front (shows text)
        sideMaterial    // back
    ];

    const geometry = new THREE.BoxGeometry(1.8, 1.2, 1.8);
    const mesh = new THREE.Mesh(geometry, materials);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Subtle glow ring around the block
    const ringGeo = new THREE.TorusGeometry(1.1, 0.05, 8, 32);
    const ringMat = new THREE.MeshBasicMaterial({
        color: 0xa78bfa,
        transparent: true,
        opacity: 0.6
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.6;
    group.add(ring);

    group.userData = { value };
    return group;
}

function createQueueSphere(value) {
    const group = new THREE.Group();

    // Main sphere
    const geometry = new THREE.SphereGeometry(1, 32, 32);
    const material = new THREE.MeshPhysicalMaterial({
        color: CONFIG.colors.queueItem,
        roughness: 0.1,
        metalness: 0.4,
        clearcoat: 0.8,
        clearcoatRoughness: 0.1,
        emissive: CONFIG.colors.queueItem,
        emissiveIntensity: 0.15
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    group.add(mesh);

    // Text label
    const textTexture = createTextTexture(value, 'rgba(6, 182, 212, 0.8)');
    const labelGeo = new THREE.PlaneGeometry(1.2, 1.2);
    const labelMat = new THREE.MeshBasicMaterial({ map: textTexture, transparent: true });
    const label = new THREE.Mesh(labelGeo, labelMat);
    label.position.z = 1.01;
    group.add(label);

    // Outer glow ring
    const ringGeo = new THREE.TorusGeometry(1.2, 0.08, 16, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.5 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    group.add(ring);

    group.userData = { value };
    return group;
}

// Particle burst effect
function createParticleBurst(position, color) {
    const particleCount = 30;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const velocities = [];

    for (let i = 0; i < particleCount; i++) {
        positions[i * 3] = position.x;
        positions[i * 3 + 1] = position.y;
        positions[i * 3 + 2] = position.z;
        velocities.push({
            x: (Math.random() - 0.5) * 0.3,
            y: Math.random() * 0.2,
            z: (Math.random() - 0.5) * 0.3
        });
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color, size: 0.15, transparent: true, opacity: 1 });
    const particles = new THREE.Points(geometry, material);
    scene.add(particles);

    // Animate particles
    let frame = 0;
    const animateParticles = () => {
        frame++;
        const posAttr = geometry.attributes.position;
        for (let i = 0; i < particleCount; i++) {
            posAttr.array[i * 3] += velocities[i].x;
            posAttr.array[i * 3 + 1] += velocities[i].y;
            posAttr.array[i * 3 + 2] += velocities[i].z;
            velocities[i].y -= 0.01; // gravity
        }
        posAttr.needsUpdate = true;
        material.opacity = 1 - frame / 60;

        if (frame < 60) requestAnimationFrame(animateParticles);
        else scene.remove(particles);
    };
    animateParticles();
}

// === Stack Operations ===
async function handlePush() {
    if (state.stack.length >= CONFIG.maxSize) {
        showFeedback('Stack Overflow!', 'error');
        showEducation('Capacity Limit', 'Stack has fixed memory. O(1) check.');
        SoundEngine.error();
        return;
    }
    const val = getInputValue();
    state.isAnimating = true;

    const mesh = createStackBlock(val);
    const targetY = 0.8 + state.stack.length * 1.4;
    mesh.position.set(-6, 25, 0); // Start from top
    mesh.scale.set(0.1, 0.1, 0.1);

    scene.add(mesh);
    state.stack.push({ value: val, mesh, baseY: targetY });

    // Animate drop with scale and bounce
    gsap.to(mesh.scale, { x: 1, y: 1, z: 1, duration: 0.3, ease: "back.out(1.7)" });
    await gsap.to(mesh.position, {
        y: targetY,
        duration: CONFIG.animDuration,
        ease: "bounce.out"
    });

    createParticleBurst(mesh.position, CONFIG.colors.stackItem);

    state.isAnimating = false;
    updateUI();
    updateStackStatus();
    incrementOps();
    showFeedback(`Pushed "${val}"`, 'success');
    showEducation('Time: O(1)', 'Push adds to top instantly. LIFO principle.');
    SoundEngine.push();
}

async function handlePop() {
    if (state.stack.length === 0) {
        showFeedback('Stack Underflow!', 'error');
        showEducation('Empty Stack', 'Cannot pop from empty. O(1) check.');
        SoundEngine.error();
        return;
    }

    state.isAnimating = true;
    const item = state.stack.pop();

    createParticleBurst(item.mesh.position, 0xf43f5e);

    // Animate lift and shrink
    gsap.to(item.mesh.scale, { x: 0.1, y: 0.1, z: 0.1, duration: 0.3, delay: 0.2 });
    await gsap.to(item.mesh.position, {
        y: 25,
        duration: 0.5,
        ease: "power2.in"
    });

    scene.remove(item.mesh);
    state.isAnimating = false;
    updateUI();
    updateStackStatus();
    incrementOps();
    showFeedback(`Popped "${item.value}"`, 'info');
    showEducation('Time: O(1)', 'Pop removes from top. Last In, First Out.');
    SoundEngine.pop();
}

function handlePeek() {
    if (state.stack.length === 0) {
        showFeedback('Stack is Empty', 'error');
        return;
    }
    const top = state.stack[state.stack.length - 1];

    // Pulse effect
    gsap.to(top.mesh.scale, { x: 1.3, y: 1.3, z: 1.3, duration: 0.2, yoyo: true, repeat: 1 });
    gsap.to(top.mesh.children[0].material, { emissiveIntensity: 0.5, duration: 0.2, yoyo: true, repeat: 1 });

    showFeedback(`Top: "${top.value}"`, 'info');
    showEducation('Time: O(1)', 'Peek views top without removing.');
}

function handleClear() {
    state.stack.forEach(item => {
        gsap.to(item.mesh.position, { y: -5, duration: 0.3, ease: "power2.in" });
        setTimeout(() => scene.remove(item.mesh), 300);
    });
    state.stack = [];
    updateUI();
    updateStackStatus();
    showFeedback('Stack Cleared', 'danger');
}

// === Batch Push ===
async function handleBatchPush() {
    const input = prompt('Enter multiple values separated by commas:\n(e.g., A,B,C,D)');
    if (!input) return;

    const values = input.split(',').map(v => v.trim()).filter(v => v.length > 0);
    if (values.length === 0) return;

    showFeedback(`Pushing ${values.length} elements...`, 'info');

    for (const val of values) {
        if (state.stack.length >= CONFIG.maxSize) {
            showFeedback('Stack Overflow! Remaining items skipped.', 'error');
            SoundEngine.error();
            break;
        }

        const mesh = createStackBlock(val);
        const targetY = 0.8 + state.stack.length * 1.4;
        mesh.position.set(-6, 25, 0);
        mesh.scale.set(0.1, 0.1, 0.1);

        scene.add(mesh);
        state.stack.push({ value: val, mesh, baseY: targetY });

        gsap.to(mesh.scale, { x: 1, y: 1, z: 1, duration: 0.2, ease: "back.out(1.7)" });
        await gsap.to(mesh.position, {
            y: targetY,
            duration: 0.3,
            ease: "bounce.out"
        });

        SoundEngine.push();
        updateUI();
        updateStackStatus();

        await new Promise(r => setTimeout(r, 150)); // Brief delay between pushes
    }

    showFeedback(`Batch push complete!`, 'success');
    SoundEngine.success();
}

// === Bracket Matching Demo ===
async function demoBracketMatch() {
    // Clear stack first
    handleClear();
    await new Promise(r => setTimeout(r, 500));

    const expression = prompt('Enter an expression to check brackets:\n(e.g., {[()]})', '{[()]}');
    if (!expression) return;

    const brackets = { '(': ')', '[': ']', '{': '}' };
    const opening = new Set(['(', '[', '{']);
    const closing = new Set([')', ']', '}']);

    showFeedback(`Checking: ${expression}`, 'info');
    showEducation('Bracket Matching', 'Use stack to match opening & closing brackets');

    let isValid = true;

    for (let i = 0; i < expression.length; i++) {
        const char = expression[i];

        if (opening.has(char)) {
            // Push opening bracket
            if (state.stack.length >= CONFIG.maxSize) {
                showFeedback('Stack overflow during demo!', 'error');
                return;
            }

            const mesh = createStackBlock(char);
            const targetY = 0.8 + state.stack.length * 1.4;
            mesh.position.set(-6, 25, 0);
            mesh.scale.set(0.1, 0.1, 0.1);

            scene.add(mesh);
            state.stack.push({ value: char, mesh, baseY: targetY });

            gsap.to(mesh.scale, { x: 1, y: 1, z: 1, duration: 0.2 });
            await gsap.to(mesh.position, { y: targetY, duration: 0.3, ease: "bounce.out" });

            SoundEngine.push();
            updateUI();
            updateStackStatus();
            await new Promise(r => setTimeout(r, 400));

        } else if (closing.has(char)) {
            // Check for matching opening bracket
            if (state.stack.length === 0) {
                showFeedback(`❌ No match for "${char}" at position ${i}`, 'error');
                SoundEngine.error();
                isValid = false;
                break;
            }

            const top = state.stack[state.stack.length - 1];
            const expected = brackets[top.value];

            if (expected === char) {
                // Match found - pop
                const item = state.stack.pop();

                // Highlight match
                gsap.to(item.mesh.children[0].material, { emissiveIntensity: 0.8, duration: 0.2 });
                await new Promise(r => setTimeout(r, 300));

                gsap.to(item.mesh.scale, { x: 0.1, y: 0.1, z: 0.1, duration: 0.2 });
                await gsap.to(item.mesh.position, { y: 20, duration: 0.3 });
                scene.remove(item.mesh);

                SoundEngine.pop();
                updateUI();
                updateStackStatus();
                await new Promise(r => setTimeout(r, 300));
            } else {
                showFeedback(`❌ Mismatch: expected "${expected}", got "${char}"`, 'error');
                SoundEngine.error();
                isValid = false;
                break;
            }
        }
    }

    if (isValid && state.stack.length === 0) {
        showFeedback('✅ Brackets are BALANCED!', 'success');
        SoundEngine.success();
        showEducation('Result: Valid', 'All brackets matched perfectly!');
    } else if (isValid && state.stack.length > 0) {
        showFeedback('❌ Unmatched opening brackets remain', 'error');
        SoundEngine.error();
    }
}

// === Reverse String Demo ===
async function demoReverseString() {
    // Get input from sidebar
    const inputField = document.getElementById('inputValue');
    const input = inputField.value.trim();

    if (!input) {
        showFeedback('Enter a string in the input field first!', 'error');
        SoundEngine.error();
        inputField.focus();
        return;
    }

    inputField.value = ''; // Clear the input field

    handleClear();
    await new Promise(r => setTimeout(r, 500));

    showFeedback(`Reversing: "${input}"`, 'info');
    showEducation('String Reversal', 'Push all chars, then pop to OUTPUT stack');

    // Create a visual indicator for the output stack area
    const outputLabel = createTextLabel('OUTPUT', 6, 0, 0);
    scene.add(outputLabel);

    // Push all characters to main stack (left side, x = -6)
    for (const char of input) {
        if (state.stack.length >= CONFIG.maxSize) {
            showFeedback('Stack full - string too long!', 'error');
            scene.remove(outputLabel);
            return;
        }

        const mesh = createStackBlock(char);
        const targetY = 0.8 + state.stack.length * 1.4;
        mesh.position.set(-6, 25, 0);
        mesh.scale.set(0.1, 0.1, 0.1);

        scene.add(mesh);
        state.stack.push({ value: char, mesh, baseY: targetY });

        gsap.to(mesh.scale, { x: 1, y: 1, z: 1, duration: 0.15 });
        await gsap.to(mesh.position, { y: targetY, duration: 0.2, ease: "bounce.out" });

        SoundEngine.push();
        updateUI();
        updateStackStatus();
        await new Promise(r => setTimeout(r, 200));
    }

    await new Promise(r => setTimeout(r, 800));
    showFeedback('Popping to OUTPUT stack →', 'info');

    // Pop from main stack and push to output stack (right side, x = 6)
    let reversed = '';
    const outputStack = [];

    while (state.stack.length > 0) {
        const item = state.stack.pop();
        reversed += item.value;

        // Animate: lift up, move right, drop down to output position
        const outputY = 0.8 + outputStack.length * 1.4;

        // Lift up
        await gsap.to(item.mesh.position, { y: 12, duration: 0.2 });

        // Move to output stack position
        await gsap.to(item.mesh.position, { x: 6, duration: 0.3, ease: "power2.inOut" });

        // Drop to output stack
        gsap.to(item.mesh.position, { y: outputY, duration: 0.25, ease: "bounce.out" });
        item.baseY = outputY;
        outputStack.push(item);

        SoundEngine.pop();
        SoundEngine.push();
        updateUI();
        updateStackStatus();
        await new Promise(r => setTimeout(r, 250));
    }

    showFeedback(`✅ Reversed: "${reversed}"`, 'success');
    SoundEngine.success();
    showEducation('Result', `"${input}" → "${reversed}"`);

    // Keep output stack visible for a few seconds, then clean up
    await new Promise(r => setTimeout(r, 3000));

    // Fade out output stack
    for (const item of outputStack) {
        gsap.to(item.mesh.scale, { x: 0, y: 0, z: 0, duration: 0.3 });
        setTimeout(() => scene.remove(item.mesh), 300);
    }
    scene.remove(outputLabel);
}

// Helper: Create a 3D text label
function createTextLabel(text, x, y, z) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(0, 0, 256, 64);

    ctx.font = 'bold 32px Arial';
    ctx.fillStyle = '#22d3ee';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 32);

    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true });
    const sprite = new THREE.Sprite(material);
    sprite.position.set(x, y, z);
    sprite.scale.set(4, 1, 1);

    return sprite;
}

// === Stack Status Update ===
function updateStackStatus() {
    const fillEl = document.getElementById('stackFill');
    const textEl = document.getElementById('stackStatusText');
    if (!fillEl || !textEl) return;

    const percentage = (state.stack.length / CONFIG.maxSize) * 100;
    fillEl.style.width = percentage + '%';

    // Remove all state classes
    fillEl.classList.remove('warning', 'danger');

    if (state.stack.length === 0) {
        textEl.textContent = '📭 Stack is EMPTY';
        fillEl.style.background = 'var(--info)';
        // Animate empty state on cylinder
        if (stackContainer) {
            gsap.to(stackContainer.children[0].material, {
                emissiveIntensity: 0.3,
                duration: 0.5,
                yoyo: true,
                repeat: 2
            });
        }
    } else if (state.stack.length >= CONFIG.maxSize) {
        textEl.textContent = '🔴 Stack is FULL!';
        fillEl.classList.add('danger');
        // Danger animation
        if (stackContainer) {
            gsap.to(stackContainer.children[0].material.color, {
                r: 0.9, g: 0.2, b: 0.2,
                duration: 0.3
            });
        }
    } else if (state.stack.length >= CONFIG.maxSize - 2) {
        textEl.textContent = `⚠️ Almost full (${state.stack.length}/${CONFIG.maxSize})`;
        fillEl.classList.add('warning');
    } else {
        textEl.textContent = `${state.stack.length}/${CONFIG.maxSize} elements`;
        fillEl.style.background = 'var(--success)';
        // Reset cylinder color
        if (stackContainer) {
            gsap.to(stackContainer.children[0].material.color, {
                r: 0.545, g: 0.361, b: 0.965,
                duration: 0.3
            });
        }
    }
}

// === Operation Counter ===
function incrementOps() {
    state.opsCount++;
    const opsEl = document.getElementById('opsCount');
    if (opsEl) {
        opsEl.textContent = state.opsCount;
        // Brief highlight animation
        gsap.fromTo(opsEl, { scale: 1.3, color: '#22d3ee' }, { scale: 1, color: 'white', duration: 0.3 });
    }
}

// === Reset Camera ===
function resetCamera() {
    if (!controls || !camera) return;

    const targetPos = state.mode === 'stack'
        ? { x: -6, y: 15, z: 20 }
        : state.mode === 'queue'
            ? { x: 0, y: 12, z: 20 }
            : { x: 0, y: 15, z: 25 };

    gsap.to(camera.position, {
        ...targetPos,
        duration: 1,
        ease: "power2.inOut"
    });

    gsap.to(controls.target, {
        x: 0, y: 4, z: 0,
        duration: 1,
        ease: "power2.inOut",
        onUpdate: () => controls.update()
    });

    showFeedback('Camera reset!', 'info');
}

// === Sort Stack Demo ===
async function demoSortStack() {
    // Get input from sidebar (comma-separated numbers)
    const inputField = document.getElementById('inputValue');
    const input = inputField.value.trim();

    if (!input) {
        showFeedback('Enter comma-separated numbers (e.g., 5,2,8,1,9)', 'error');
        SoundEngine.error();
        inputField.focus();
        return;
    }

    // Parse numbers from input
    const nums = input.split(',').map(n => n.trim()).filter(n => n.length > 0);

    if (nums.length === 0) {
        showFeedback('Enter valid numbers separated by commas', 'error');
        return;
    }

    if (nums.length > CONFIG.maxSize) {
        showFeedback(`Too many numbers! Max capacity is ${CONFIG.maxSize}`, 'error');
        SoundEngine.error();
        return;
    }

    inputField.value = ''; // Clear input

    handleClear();
    await new Promise(r => setTimeout(r, 500));

    showFeedback(`Creating stack: [${nums.join(', ')}]`, 'info');
    showEducation('Sort Stack', 'Uses auxiliary stack to sort elements');

    // Push random numbers
    for (const num of nums) {
        const mesh = createStackBlock(String(num));
        const targetY = 0.8 + state.stack.length * 1.4;
        mesh.position.set(-6, 25, 0);
        mesh.scale.set(0.1, 0.1, 0.1);

        scene.add(mesh);
        state.stack.push({ value: String(num), mesh, baseY: targetY });

        gsap.to(mesh.scale, { x: 1, y: 1, z: 1, duration: 0.15 });
        await gsap.to(mesh.position, { y: targetY, duration: 0.2, ease: "bounce.out" });

        SoundEngine.push();
        incrementOps();
        updateUI();
        updateStackStatus();
        await new Promise(r => setTimeout(r, 150));
    }

    await new Promise(r => setTimeout(r, 1000));
    showFeedback('Now sorting using auxiliary stack...', 'info');

    // Sort using auxiliary stack technique
    const tempStack = [];

    while (state.stack.length > 0) {
        // Pop from main stack
        const current = state.stack.pop();
        const currentVal = parseInt(current.value);

        // Animate pop
        gsap.to(current.mesh.position, { y: 15, x: 0, duration: 0.3 });
        await new Promise(r => setTimeout(r, 300));

        incrementOps();

        // Move items from temp back to main if they're larger
        while (tempStack.length > 0 && parseInt(tempStack[tempStack.length - 1].value) > currentVal) {
            const item = tempStack.pop();

            // Move back visually
            const newY = 0.8 + state.stack.length * 1.4;
            gsap.to(item.mesh.position, { x: -6, y: newY, duration: 0.3 });
            item.baseY = newY;
            state.stack.push(item);

            incrementOps();
            updateUI();
            await new Promise(r => setTimeout(r, 200));
        }

        // Push current to temp
        tempStack.push(current);
        gsap.to(current.mesh.position, { x: 6, y: 0.8 + (tempStack.length - 1) * 1.4, duration: 0.3 });

        updateUI();
        updateStackStatus();
        await new Promise(r => setTimeout(r, 300));
    }

    // Move all back from temp to main (now sorted)
    showFeedback('Moving sorted elements back...', 'info');
    while (tempStack.length > 0) {
        const item = tempStack.pop();
        const newY = 0.8 + state.stack.length * 1.4;

        gsap.to(item.mesh.position, { x: -6, y: newY, duration: 0.3 });
        item.baseY = newY;
        state.stack.push(item);

        SoundEngine.push();
        incrementOps();
        updateUI();
        updateStackStatus();
        await new Promise(r => setTimeout(r, 200));
    }

    const sorted = state.stack.map(s => s.value).join(', ');
    showFeedback(`✅ Sorted: [${sorted}]`, 'success');
    SoundEngine.success();
    showEducation('Complete!', `Stack sorted in ${state.opsCount} operations`);
}

// === Queue Operations ===
async function handleEnqueue() {
    if (state.queue.length >= CONFIG.maxSize) {
        showFeedback('Queue Full!', 'error');
        SoundEngine.error();
        return;
    }
    const val = getInputValue();
    state.isAnimating = true;

    const mesh = createQueueSphere(val);
    const targetX = -9 + state.queue.length * 2.3;
    mesh.position.set(15, 1.5, 0); // Start from right portal
    mesh.scale.set(0.1, 0.1, 0.1);

    scene.add(mesh);
    state.queue.push({ value: val, mesh });

    // Animate entry
    gsap.to(mesh.scale, { x: 1, y: 1, z: 1, duration: 0.3, ease: "elastic.out(1, 0.5)" });
    await gsap.to(mesh.position, {
        x: targetX,
        duration: 0.6,
        ease: "power2.out"
    });

    createParticleBurst(mesh.position, CONFIG.colors.queueItem);

    state.isAnimating = false;
    updateUI();
    showFeedback(`Enqueued "${val}"`, 'success');
    showEducation('Time: O(1)', 'Enqueue adds to Rear. FIFO principle.');
    SoundEngine.enqueue();
}

async function handleDequeue() {
    if (state.queue.length === 0) {
        showFeedback('Queue Empty!', 'error');
        SoundEngine.error();
        return;
    }

    state.isAnimating = true;
    const item = state.queue.shift();

    createParticleBurst(item.mesh.position, 0xf43f5e);

    // Animate exit to left portal
    gsap.to(item.mesh.scale, { x: 0.1, y: 0.1, z: 0.1, duration: 0.3, delay: 0.2 });
    await gsap.to(item.mesh.position, {
        x: -15,
        duration: 0.4,
        ease: "power2.in"
    });
    scene.remove(item.mesh);

    // Shift remaining items forward
    const promises = state.queue.map((q, i) => {
        const newX = -9 + i * 2.3;
        return gsap.to(q.mesh.position, { x: newX, duration: 0.4, ease: "power2.out" });
    });
    await Promise.all(promises);

    state.isAnimating = false;
    updateUI();
    showFeedback(`Dequeued "${item.value}"`, 'info');
    showEducation('Time: O(n)*', '*Array shifts all items. Linked List: O(1).');
    SoundEngine.dequeue();
}

function handlePeekQueue() {
    if (state.queue.length === 0) {
        showFeedback('Queue Empty', 'error');
        return;
    }
    const front = state.queue[0];
    gsap.to(front.mesh.scale, { x: 1.3, y: 1.3, z: 1.3, duration: 0.2, yoyo: true, repeat: 1 });
    showFeedback(`Front: "${front.value}"`, 'info');
    showEducation('Time: O(1)', 'Peek views Front directly.');
}

function handleQueueClear() {
    state.queue.forEach(item => {
        gsap.to(item.mesh.position, { y: -5, duration: 0.3 });
        setTimeout(() => scene.remove(item.mesh), 300);
    });
    state.queue = [];
    updateUI();
    showFeedback('Queue Cleared', 'danger');
}

// === BST Data Structure ===
class BSTNode {
    constructor(value) {
        this.value = value;
        this.left = null;
        this.right = null;
        this.mesh = null;
        this.lineMesh = null; // Line connecting to parent
        this.x = 0;
        this.y = 0;
        this.z = 0;
    }
}

class BST {
    constructor() {
        this.root = null;
        this.nodeCount = 0;
    }

    insert(value) {
        const newNode = new BSTNode(value);
        this.nodeCount++;

        if (!this.root) {
            this.root = newNode;
            return { node: newNode, path: [] };
        }

        const path = [];
        let current = this.root;
        let parent = null;
        let isLeft = false;

        while (current) {
            path.push({ node: current, direction: value < current.value ? 'left' : 'right' });
            parent = current;
            if (value < current.value) {
                isLeft = true;
                current = current.left;
            } else {
                isLeft = false;
                current = current.right;
            }
        }

        if (isLeft) {
            parent.left = newNode;
        } else {
            parent.right = newNode;
        }

        return { node: newNode, path, parent, isLeft };
    }

    search(value) {
        const path = [];
        let current = this.root;

        while (current) {
            path.push(current);
            if (value === current.value) {
                return { found: true, node: current, path };
            } else if (value < current.value) {
                current = current.left;
            } else {
                current = current.right;
            }
        }

        return { found: false, path };
    }

    inorder(node = this.root, result = []) {
        if (node) {
            this.inorder(node.left, result);
            result.push(node);
            this.inorder(node.right, result);
        }
        return result;
    }

    preorder(node = this.root, result = []) {
        if (node) {
            result.push(node);
            this.preorder(node.left, result);
            this.preorder(node.right, result);
        }
        return result;
    }

    postorder(node = this.root, result = []) {
        if (node) {
            this.postorder(node.left, result);
            this.postorder(node.right, result);
            result.push(node);
        }
        return result;
    }

    clear() {
        this.root = null;
        this.nodeCount = 0;
    }

    // Get tree height
    getHeight(node = this.root) {
        if (!node) return 0;
        return 1 + Math.max(this.getHeight(node.left), this.getHeight(node.right));
    }

    // Count leaf nodes
    getLeafCount(node = this.root) {
        if (!node) return 0;
        if (!node.left && !node.right) return 1;
        return this.getLeafCount(node.left) + this.getLeafCount(node.right);
    }

    // Get minimum value
    getMin() {
        if (!this.root) return null;
        let node = this.root;
        while (node.left) node = node.left;
        return node.value;
    }

    // Get maximum value
    getMax() {
        if (!this.root) return null;
        let node = this.root;
        while (node.right) node = node.right;
        return node.value;
    }

    // Find node and its parent
    findWithParent(value) {
        let parent = null;
        let current = this.root;
        let isLeft = false;

        while (current && current.value !== value) {
            parent = current;
            if (value < current.value) {
                current = current.left;
                isLeft = true;
            } else {
                current = current.right;
                isLeft = false;
            }
        }

        return { node: current, parent, isLeft };
    }

    // Find minimum in subtree
    findMin(node) {
        while (node.left) {
            node = node.left;
        }
        return node;
    }

    // Delete node
    delete(value) {
        const { node, parent, isLeft } = this.findWithParent(value);

        if (!node) return { success: false };

        const deleteInfo = { node, parent, isLeft };

        // Case 1: Leaf node (no children)
        if (!node.left && !node.right) {
            if (!parent) {
                this.root = null;
            } else if (isLeft) {
                parent.left = null;
            } else {
                parent.right = null;
            }
            deleteInfo.type = 'leaf';
        }
        // Case 2: One child
        else if (!node.left || !node.right) {
            const child = node.left || node.right;
            if (!parent) {
                this.root = child;
            } else if (isLeft) {
                parent.left = child;
            } else {
                parent.right = child;
            }
            deleteInfo.type = 'oneChild';
            deleteInfo.child = child;
        }
        // Case 3: Two children - find inorder successor
        else {
            const successor = this.findMin(node.right);
            const successorValue = successor.value;

            // Delete the successor first
            this.delete(successorValue);

            // Replace node value with successor value
            node.value = successorValue;
            deleteInfo.type = 'twoChildren';
            deleteInfo.successor = successor;
            deleteInfo.newValue = successorValue;
        }

        this.nodeCount--;
        return { success: true, ...deleteInfo };
    }
}

// BST instance
let bst = new BST();

// === Create 3D Tree Container ===
function createTreeContainer() {
    treeContainer = new THREE.Group();
    treeContainer.position.set(0, 0, 0);
    treeContainer.visible = false;
    scene.add(treeContainer);
}

// === Create 3D Tree Node ===
function createTreeNode(value) {
    const group = new THREE.Group();

    // Node sphere
    const geometry = new THREE.SphereGeometry(1.2, 32, 32);
    const material = new THREE.MeshPhysicalMaterial({
        color: CONFIG.colors.treeNode,
        roughness: 0.2,
        metalness: 0.3,
        emissive: CONFIG.colors.treeNode,
        emissiveIntensity: 0.15
    });
    const sphere = new THREE.Mesh(geometry, material);
    sphere.castShadow = true;
    group.add(sphere);

    // Text label
    const textTexture = createTextTexture(String(value), 'rgba(245, 158, 11, 0.8)');
    const labelGeo = new THREE.PlaneGeometry(1.8, 1.8);
    const labelMat = new THREE.MeshBasicMaterial({ map: textTexture, transparent: true });
    const label = new THREE.Mesh(labelGeo, labelMat);
    label.position.z = 1.3;
    group.add(label);

    // Glow ring
    const ringGeo = new THREE.TorusGeometry(1.5, 0.08, 16, 32);
    const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.4
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    group.add(ring);

    group.userData = { value };
    return group;
}

// === Create Line Between Nodes ===
function createNodeLine(fromPos, toPos) {
    const points = [
        new THREE.Vector3(fromPos.x, fromPos.y, fromPos.z),
        new THREE.Vector3(toPos.x, toPos.y, toPos.z)
    ];
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
        color: 0xfbbf24,
        linewidth: 2,
        transparent: true,
        opacity: 0.6
    });
    return new THREE.Line(geometry, material);
}

// Calculate node position based on level and index
function calculateNodePosition(level, direction, parentX) {
    const spread = 8 / Math.pow(1.8, level);
    const y = 12 - level * 3.5;
    const x = direction === 'left' ? parentX - spread : parentX + spread;
    return { x, y, z: 0 };
}

// Rebuild entire tree visuals from BST structure
function rebuildTreeVisuals() {
    // Clear all current visuals
    while (treeContainer.children.length > 0) {
        treeContainer.remove(treeContainer.children[0]);
    }

    if (!bst.root) return;

    // Traverse BST and create new meshes with correct positions
    function buildNodeVisual(node, level, parentX, direction, parentNode) {
        if (!node) return;

        // Calculate position
        let pos;
        if (level === 0) {
            pos = { x: 0, y: 12, z: 0 };
        } else {
            pos = calculateNodePosition(level, direction, parentX);
        }

        node.x = pos.x;
        node.y = pos.y;
        node.z = pos.z;

        // Create mesh
        const mesh = createTreeNode(node.value);
        mesh.position.set(pos.x, pos.y, pos.z);
        node.mesh = mesh;
        treeContainer.add(mesh);

        // Create line to parent
        if (parentNode) {
            const line = createNodeLine(
                { x: parentNode.x, y: parentNode.y, z: 0 },
                { x: pos.x, y: pos.y, z: 0 }
            );
            node.lineMesh = line;
            treeContainer.add(line);
        }

        // Recursively build children
        buildNodeVisual(node.left, level + 1, pos.x, 'left', node);
        buildNodeVisual(node.right, level + 1, pos.x, 'right', node);
    }

    buildNodeVisual(bst.root, 0, 0, null, null);
}

// === Tree Operations ===
async function handleTreeInsert() {
    const inputField = document.getElementById('inputValue');
    const input = inputField.value.trim();

    if (!input || isNaN(parseInt(input))) {
        showFeedback('Enter a number to insert', 'error');
        SoundEngine.error();
        inputField.focus();
        return;
    }

    const value = parseInt(input);
    inputField.value = '';

    if (bst.nodeCount >= 15) {
        showFeedback('Tree is full (max 15 nodes for visibility)', 'error');
        SoundEngine.error();
        return;
    }

    state.isAnimating = true;
    const { node, path, parent, isLeft } = bst.insert(value);

    // Create 3D node
    const mesh = createTreeNode(value);
    node.mesh = mesh;

    // Calculate position
    let targetPos;
    if (!parent) {
        // Root node
        targetPos = { x: 0, y: 12, z: 0 };
    } else {
        const parentLevel = path.length - 1;
        targetPos = calculateNodePosition(path.length, isLeft ? 'left' : 'right', parent.x);
    }

    node.x = targetPos.x;
    node.y = targetPos.y;
    node.z = targetPos.z;

    // Start above and animate down
    mesh.position.set(targetPos.x, 25, 0);
    mesh.scale.set(0.1, 0.1, 0.1);
    treeContainer.add(mesh);

    // Highlight path
    for (const step of path) {
        if (step.node.mesh) {
            gsap.to(step.node.mesh.children[0].material, {
                emissiveIntensity: 0.6,
                duration: 0.2
            });
            await new Promise(r => setTimeout(r, 300));
            gsap.to(step.node.mesh.children[0].material, {
                emissiveIntensity: 0.15,
                duration: 0.2
            });
        }
    }

    // Animate node appearing
    gsap.to(mesh.scale, { x: 1, y: 1, z: 1, duration: 0.3, ease: "back.out(1.7)" });
    await gsap.to(mesh.position, { y: targetPos.y, duration: 0.5, ease: "bounce.out" });

    // Draw line to parent
    if (parent && parent.mesh) {
        const line = createNodeLine(
            { x: parent.x, y: parent.y, z: 0 },
            { x: node.x, y: node.y, z: 0 }
        );
        node.lineMesh = line;
        treeContainer.add(line);
    }

    createParticleBurst(mesh.position, CONFIG.colors.treeNode);
    SoundEngine.push();

    state.isAnimating = false;
    updateUI();
    updateTreeInfo();
    showFeedback(`Inserted ${value}`, 'success');
    showEducation('Time: O(log n)', 'BST insert follows a path from root to leaf');
}

async function handleTreeSearch() {
    const inputField = document.getElementById('inputValue');
    const input = inputField.value.trim();

    if (!input || isNaN(parseInt(input))) {
        showFeedback('Enter a number to search', 'error');
        return;
    }

    const value = parseInt(input);
    inputField.value = '';

    if (!bst.root) {
        showFeedback('Tree is empty!', 'error');
        return;
    }

    showFeedback(`Searching for ${value}...`, 'info');

    const { found, node, path } = bst.search(value);

    // Animate search path
    for (let i = 0; i < path.length; i++) {
        const n = path[i];
        if (n.mesh) {
            // Highlight current node
            gsap.to(n.mesh.children[0].material, {
                emissiveIntensity: 0.8,
                color: found && i === path.length - 1 ? new THREE.Color(0x22c55e) : new THREE.Color(0x3b82f6),
                duration: 0.3
            });
            gsap.to(n.mesh.scale, { x: 1.2, y: 1.2, z: 1.2, duration: 0.2 });

            SoundEngine.playTone(440 + i * 50, 0.1, 'sine', 0.1);
            await new Promise(r => setTimeout(r, 500));

            // Reset if not the found node
            if (!(found && i === path.length - 1)) {
                gsap.to(n.mesh.children[0].material, {
                    emissiveIntensity: 0.15,
                    color: new THREE.Color(CONFIG.colors.treeNode),
                    duration: 0.3
                });
                gsap.to(n.mesh.scale, { x: 1, y: 1, z: 1, duration: 0.2 });
            }
        }
    }

    if (found) {
        showFeedback(`✅ Found ${value}!`, 'success');
        SoundEngine.success();
        showEducation('Time: O(log n)', `Found after ${path.length} comparisons`);

        // Keep found node highlighted briefly
        await new Promise(r => setTimeout(r, 1500));
        gsap.to(node.mesh.children[0].material, {
            emissiveIntensity: 0.15,
            color: new THREE.Color(CONFIG.colors.treeNode),
            duration: 0.3
        });
        gsap.to(node.mesh.scale, { x: 1, y: 1, z: 1, duration: 0.2 });
    } else {
        showFeedback(`❌ ${value} not found`, 'error');
        SoundEngine.error();
    }
}

async function handleTreeTraversals() {
    if (!bst.root) {
        showFeedback('Tree is empty!', 'error');
        return;
    }

    // Get traversal type from dropdown
    const traversalType = document.getElementById('traversalType').value;
    const speed = parseFloat(document.getElementById('traversalSpeed').value);
    const delay = 600 / speed; // Base delay adjusted by speed

    let nodes, traversalName;
    switch (traversalType) {
        case 'inorder':
            nodes = bst.inorder();
            traversalName = 'Inorder (L-Root-R)';
            break;
        case 'preorder':
            nodes = bst.preorder();
            traversalName = 'Preorder (Root-L-R)';
            break;
        case 'postorder':
            nodes = bst.postorder();
            traversalName = 'Postorder (L-R-Root)';
            break;
        default:
            return;
    }

    showFeedback(`${traversalName} at ${speed}x speed...`, 'info');
    showEducation(traversalName, `Visiting ${nodes.length} nodes`);

    const result = [];

    for (const node of nodes) {
        if (node.mesh) {
            // Highlight node - purple glow
            gsap.to(node.mesh.children[0].material, {
                emissiveIntensity: 0.8,
                color: new THREE.Color(0x8b5cf6),
                duration: 0.15 / speed
            });
            gsap.to(node.mesh.scale, { x: 1.3, y: 1.3, z: 1.3, duration: 0.1 / speed });

            result.push(node.value);
            SoundEngine.playTone(300 + node.value * 3, 0.15, 'sine', 0.1);

            await new Promise(r => setTimeout(r, delay));

            // Reset
            gsap.to(node.mesh.children[0].material, {
                emissiveIntensity: 0.15,
                color: new THREE.Color(CONFIG.colors.treeNode),
                duration: 0.15 / speed
            });
            gsap.to(node.mesh.scale, { x: 1, y: 1, z: 1, duration: 0.1 / speed });
        }
    }

    showFeedback(`${traversalName}: [${result.join(', ')}]`, 'success');
    SoundEngine.success();
}

// Speed display update
function updateSpeedDisplay(value) {
    document.getElementById('speedDisplay').textContent = value + 'x';
}

async function handleTreeDelete() {
    const inputField = document.getElementById('inputValue');
    const input = inputField.value.trim();

    if (!input || isNaN(parseInt(input))) {
        showFeedback('Enter a number to delete', 'error');
        SoundEngine.error();
        inputField.focus();
        return;
    }

    const value = parseInt(input);
    inputField.value = '';

    if (!bst.root) {
        showFeedback('Tree is empty!', 'error');
        return;
    }

    // Find the node
    const { found, node, path } = bst.search(value);

    if (!found) {
        showFeedback(`${value} not found in tree`, 'error');
        SoundEngine.error();
        return;
    }

    showFeedback(`Deleting ${value}...`, 'info');

    // Determine deletion type for education
    let deleteType = '';
    if (!node.left && !node.right) {
        deleteType = 'leaf node (no children)';
    } else if (!node.left || !node.right) {
        deleteType = 'node with one child';
    } else {
        deleteType = 'node with two children (using successor)';
    }

    // Highlight path to the node in red
    for (const n of path) {
        if (n.mesh) {
            gsap.to(n.mesh.children[0].material, {
                emissiveIntensity: 0.6,
                color: new THREE.Color(0xef4444),
                duration: 0.2
            });
            await new Promise(r => setTimeout(r, 200));
        }
    }

    // Show successor hint for two-children case
    if (node.left && node.right) {
        let successor = node.right;
        while (successor.left) successor = successor.left;
        if (successor.mesh) {
            gsap.to(successor.mesh.children[0].material, {
                color: new THREE.Color(0x22c55e),
                emissiveIntensity: 0.8,
                duration: 0.3
            });
            showFeedback(`Replacing with successor: ${successor.value}`, 'info');
        }
    }

    await new Promise(r => setTimeout(r, 800));

    // Perform the actual deletion in BST data structure
    bst.delete(value);

    // Rebuild the entire visual tree from BST structure
    rebuildTreeVisuals();

    SoundEngine.pop();
    updateUI();
    updateTreeInfo();
    showFeedback(`✅ Deleted ${value}`, 'success');
    showEducation('Deletion', `Removed ${deleteType}`);
}

function handleTreeClear() {
    // Remove all meshes
    while (treeContainer.children.length > 0) {
        const child = treeContainer.children[0];
        gsap.to(child.scale, { x: 0, y: 0, z: 0, duration: 0.3 });
        setTimeout(() => treeContainer.remove(child), 300);
    }

    bst.clear();
    updateUI();
    updateTreeInfo();
    showFeedback('Tree Cleared', 'danger');
}

// === Sorting Visualization ===

// Create the sorting visualization container
function createSortingContainer() {
    sortingContainer = new THREE.Group();

    // Base platform
    const baseGeo = new THREE.BoxGeometry(20, 0.3, 6);
    const baseMat = new THREE.MeshStandardMaterial({
        color: 0x1a1a2e,
        metalness: 0.7,
        roughness: 0.3,
        emissive: 0x10b981,
        emissiveIntensity: 0.15
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0;
    base.receiveShadow = true;
    sortingContainer.add(base);

    // Glowing edge
    const edgeGeo = new THREE.BoxGeometry(20.2, 0.1, 6.2);
    const edgeMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.6
    });
    const edge = new THREE.Mesh(edgeGeo, edgeMat);
    edge.position.y = 0.2;
    sortingContainer.add(edge);

    // Side boundaries
    const boundaryMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.3
    });

    [-3, 3].forEach(z => {
        const boundaryGeo = new THREE.BoxGeometry(20, 0.5, 0.1);
        const boundary = new THREE.Mesh(boundaryGeo, boundaryMat);
        boundary.position.set(0, 0.4, z);
        sortingContainer.add(boundary);
    });

    sortingContainer.position.set(0, 0, 0);
    sortingContainer.visible = false;
    scene.add(sortingContainer);
}

// Create a single sorting bar
function createSortingBar(value, index, maxValue, totalBars) {
    const group = new THREE.Group();

    // Calculate dimensions
    const barWidth = 18 / totalBars - 0.2;
    const barHeight = (value / maxValue) * 10 + 1;
    const xPos = -9 + (index * (18 / totalBars)) + barWidth / 2 + 0.1;

    // Color gradient based on value (purple to blue)
    const hue = 0.7 + (value / maxValue) * 0.15; // Purple range
    const color = new THREE.Color().setHSL(hue, 0.7, 0.5);

    // Main bar geometry
    const barGeo = new THREE.BoxGeometry(barWidth, barHeight, 1.5);
    const barMat = new THREE.MeshStandardMaterial({
        color: color,
        metalness: 0.4,
        roughness: 0.3,
        emissive: color,
        emissiveIntensity: 0.2
    });
    const bar = new THREE.Mesh(barGeo, barMat);
    bar.position.y = barHeight / 2 + 0.2;
    bar.castShadow = true;
    bar.receiveShadow = true;
    group.add(bar);

    // Value label on top
    const textTexture = createTextTexture(value, 'rgba(16, 185, 129, 0.8)');
    const labelGeo = new THREE.PlaneGeometry(barWidth * 0.8, barWidth * 0.8);
    const labelMat = new THREE.MeshBasicMaterial({ map: textTexture, transparent: true });
    const label = new THREE.Mesh(labelGeo, labelMat);
    label.position.y = barHeight + 0.8;
    label.rotation.x = -0.3;
    group.add(label);

    // Glow ring at base
    const glowGeo = new THREE.TorusGeometry(barWidth * 0.4, 0.05, 8, 16);
    const glowMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.5
    });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.rotation.x = Math.PI / 2;
    glow.position.y = 0.25;
    group.add(glow);

    group.position.x = xPos;
    group.userData = { value, index, originalColor: color.getHex(), barMesh: bar, barHeight };

    return group;
}

// Generate random array and render bars
function handleGenerateArray() {
    if (state.sortingInProgress) {
        showFeedback('Sort in progress!', 'warning');
        return;
    }

    // Clear existing bars
    handleSortingClear(true);

    const size = CONFIG.sortingArraySize;
    const maxValue = 100;

    // Generate random values
    state.sortingArray = [];
    for (let i = 0; i < size; i++) {
        state.sortingArray.push(Math.floor(Math.random() * maxValue) + 10);
    }

    // Create bars
    state.sortingBars = [];
    const maxVal = Math.max(...state.sortingArray);

    state.sortingArray.forEach((value, index) => {
        const bar = createSortingBar(value, index, maxVal, size);
        bar.scale.set(0, 0, 0);
        sortingContainer.add(bar);
        state.sortingBars.push(bar);

        // Animate entry
        gsap.to(bar.scale, {
            x: 1, y: 1, z: 1,
            duration: 0.4,
            delay: index * 0.05,
            ease: "back.out(1.7)"
        });
    });

    // Reset stats
    state.sortingStats = { comparisons: 0, swaps: 0 };
    updateSortingStats();
    document.getElementById('sortStatus').textContent = 'Ready';

    showFeedback(`Generated ${size} elements`, 'success');
    SoundEngine.success();
}

// Highlight bars for comparison
function highlightBars(indices, color) {
    indices.forEach(i => {
        if (state.sortingBars[i]) {
            const bar = state.sortingBars[i].userData.barMesh;
            gsap.to(bar.material, {
                emissiveIntensity: 0.6,
                duration: 0.15
            });
            gsap.to(bar.material.color, {
                r: (color >> 16 & 255) / 255,
                g: (color >> 8 & 255) / 255,
                b: (color & 255) / 255,
                duration: 0.15
            });
        }
    });
}

// Reset bar colors
function resetBarColors(indices) {
    indices.forEach(i => {
        if (state.sortingBars[i]) {
            const barData = state.sortingBars[i].userData;
            const bar = barData.barMesh;
            const origColor = new THREE.Color(barData.originalColor);
            gsap.to(bar.material, { emissiveIntensity: 0.2, duration: 0.2 });
            gsap.to(bar.material.color, {
                r: origColor.r,
                g: origColor.g,
                b: origColor.b,
                duration: 0.2
            });
        }
    });
}

// Mark bar as sorted
function markAsSorted(index) {
    if (state.sortingBars[index]) {
        const bar = state.sortingBars[index].userData.barMesh;
        const sortedColor = new THREE.Color(CONFIG.colors.sortingSorted);
        gsap.to(bar.material.color, {
            r: sortedColor.r,
            g: sortedColor.g,
            b: sortedColor.b,
            duration: 0.3
        });
        gsap.to(bar.material, { emissiveIntensity: 0.4, duration: 0.3 });
        createParticleBurst(state.sortingBars[index].position.clone().add(new THREE.Vector3(0, 5, 0)), 0x10b981);
    }
}

// Swap two bars visually
async function swapBars(i, j) {
    const barI = state.sortingBars[i];
    const barJ = state.sortingBars[j];

    const posI = barI.position.x;
    const posJ = barJ.position.x;

    const duration = 0.3 / CONFIG.sortingSpeed;

    // Animate swap with arc motion
    gsap.to(barI.position, {
        x: posJ,
        y: barI.position.y + 2,
        duration: duration / 2,
        ease: "power2.out"
    });
    gsap.to(barJ.position, {
        x: posI,
        y: barJ.position.y + 2,
        duration: duration / 2,
        ease: "power2.out"
    });

    await new Promise(r => setTimeout(r, duration * 500));

    gsap.to(barI.position, { y: 0, duration: duration / 2, ease: "bounce.out" });
    gsap.to(barJ.position, { y: 0, duration: duration / 2, ease: "bounce.out" });

    await new Promise(r => setTimeout(r, duration * 500));

    // Swap in arrays
    [state.sortingBars[i], state.sortingBars[j]] = [state.sortingBars[j], state.sortingBars[i]];
    [state.sortingArray[i], state.sortingArray[j]] = [state.sortingArray[j], state.sortingArray[i]];

    // Update indices
    state.sortingBars[i].userData.index = i;
    state.sortingBars[j].userData.index = j;
}

// Update sorting stats display
function updateSortingStats() {
    const compEl = document.getElementById('sortComparisons');
    const swapEl = document.getElementById('sortSwaps');
    if (compEl) compEl.textContent = state.sortingStats.comparisons;
    if (swapEl) swapEl.textContent = state.sortingStats.swaps;
}

// Main bubble sort algorithm with visualization
async function handleStartBubbleSort() {
    if (state.sortingArray.length === 0) {
        showFeedback('Generate an array first!', 'warning');
        return;
    }

    if (state.sortingInProgress && state.sortingPaused) {
        // Resume
        state.sortingPaused = false;
        document.getElementById('sortStatus').textContent = 'Sorting...';
        showFeedback('Resumed', 'info');
        return;
    }

    if (state.sortingInProgress) {
        showFeedback('Sort already in progress!', 'warning');
        return;
    }

    state.sortingInProgress = true;
    state.sortingPaused = false;
    state.sortingStats = { comparisons: 0, swaps: 0 };
    updateSortingStats();
    document.getElementById('sortStatus').textContent = 'Sorting...';

    showFeedback('Starting Bubble Sort...', 'info');
    showEducation('Bubble Sort', 'Repeatedly swaps adjacent elements if they are in wrong order');

    // Update info panel
    const algoEl = document.getElementById('sortAlgorithm');
    const timeEl = document.getElementById('sortTimeComplexity');
    const titleEl = document.getElementById('sortAlgorithmTitle');
    if (algoEl) algoEl.textContent = 'Bubble Sort';
    if (timeEl) timeEl.textContent = 'O(n²)';
    if (titleEl) titleEl.textContent = 'Bubble Sort';

    const n = state.sortingArray.length;
    const delay = () => new Promise(r => setTimeout(r, 500 / CONFIG.sortingSpeed));

    // Bubble sort algorithm
    for (let i = 0; i < n - 1; i++) {
        let swapped = false;

        for (let j = 0; j < n - i - 1; j++) {
            // Check for pause
            while (state.sortingPaused) {
                await new Promise(r => setTimeout(r, 100));
                if (!state.sortingInProgress) return;
            }

            if (!state.sortingInProgress) return;

            // Highlight comparing elements
            highlightBars([j, j + 1], CONFIG.colors.sortingCompare);
            SoundEngine.compare();
            state.sortingStats.comparisons++;
            updateSortingStats();

            await delay();

            // Compare and swap if needed
            if (state.sortingArray[j] > state.sortingArray[j + 1]) {
                highlightBars([j, j + 1], CONFIG.colors.sortingSwap);
                SoundEngine.swap();
                state.sortingStats.swaps++;
                updateSortingStats();

                await swapBars(j, j + 1);
                swapped = true;
            }

            resetBarColors([j, j + 1]);
        }

        // Mark the last element of this pass as sorted
        markAsSorted(n - 1 - i);
        SoundEngine.sorted();

        // If no swaps, array is sorted
        if (!swapped) {
            // Mark remaining elements as sorted
            for (let k = 0; k < n - i - 1; k++) {
                markAsSorted(k);
            }
            break;
        }
    }

    // Mark first element as sorted
    if (state.sortingInProgress) {
        markAsSorted(0);
    }

    state.sortingInProgress = false;
    document.getElementById('sortStatus').textContent = 'Complete!';
    showFeedback('🎉 Sorting Complete!', 'success');
    showEducation('Complete!', `${state.sortingStats.comparisons} comparisons, ${state.sortingStats.swaps} swaps`);
    SoundEngine.success();
}

// Highlight minimum candidate with gold/orange glow
function highlightMinimum(index) {
    if (state.sortingBars[index]) {
        const bar = state.sortingBars[index].userData.barMesh;
        const minColor = new THREE.Color(0xf59e0b); // Gold/amber
        gsap.to(bar.material, { emissiveIntensity: 0.7, duration: 0.15 });
        gsap.to(bar.material.color, {
            r: minColor.r, g: minColor.g, b: minColor.b, duration: 0.15
        });
        gsap.to(bar.material.emissive, {
            r: minColor.r, g: minColor.g, b: minColor.b, duration: 0.15
        });
        // Slight scale pulse to distinguish from scan highlight
        gsap.to(state.sortingBars[index].scale, {
            y: 1.08, duration: 0.2, ease: "power2.out"
        });
    }
}

// Reset minimum highlight
function resetMinimumHighlight(index) {
    if (state.sortingBars[index]) {
        const barData = state.sortingBars[index].userData;
        const bar = barData.barMesh;
        const origColor = new THREE.Color(barData.originalColor);
        gsap.to(bar.material, { emissiveIntensity: 0.2, duration: 0.2 });
        gsap.to(bar.material.color, {
            r: origColor.r, g: origColor.g, b: origColor.b, duration: 0.2
        });
        gsap.to(bar.material.emissive, {
            r: origColor.r, g: origColor.g, b: origColor.b, duration: 0.2
        });
        gsap.to(state.sortingBars[index].scale, {
            y: 1, duration: 0.2, ease: "power2.out"
        });
    }
}

// Main selection sort algorithm with visualization
async function handleStartSelectionSort() {
    if (state.sortingArray.length === 0) {
        showFeedback('Generate an array first!', 'warning');
        return;
    }

    if (state.sortingInProgress && state.sortingPaused) {
        // Resume
        state.sortingPaused = false;
        document.getElementById('sortStatus').textContent = 'Sorting...';
        showFeedback('Resumed', 'info');
        return;
    }

    if (state.sortingInProgress) {
        showFeedback('Sort already in progress!', 'warning');
        return;
    }

    state.sortingInProgress = true;
    state.sortingPaused = false;
    state.sortingStats = { comparisons: 0, swaps: 0 };
    updateSortingStats();
    document.getElementById('sortStatus').textContent = 'Sorting...';

    showFeedback('Starting Selection Sort...', 'info');
    showEducation('Selection Sort', 'Finds the minimum element and places it at the beginning of unsorted region');

    // Update info panel
    const algoEl = document.getElementById('sortAlgorithm');
    const timeEl = document.getElementById('sortTimeComplexity');
    const titleEl = document.getElementById('sortAlgorithmTitle');
    if (algoEl) algoEl.textContent = 'Selection Sort';
    if (timeEl) timeEl.textContent = 'O(n²)';
    if (titleEl) titleEl.textContent = 'Selection Sort';

    const n = state.sortingArray.length;
    const delay = () => new Promise(r => setTimeout(r, 500 / CONFIG.sortingSpeed));

    // Selection sort algorithm
    for (let i = 0; i < n - 1; i++) {
        let minIdx = i;

        // Highlight the current minimum candidate with gold glow
        highlightMinimum(minIdx);

        // Scan unsorted portion for the minimum
        for (let j = i + 1; j < n; j++) {
            // Check for pause
            while (state.sortingPaused) {
                await new Promise(r => setTimeout(r, 100));
                if (!state.sortingInProgress) return;
            }

            if (!state.sortingInProgress) return;

            // Highlight the bar being scanned (blue)
            highlightBars([j], CONFIG.colors.sortingCompare);
            SoundEngine.compare();
            state.sortingStats.comparisons++;
            updateSortingStats();

            await delay();

            // Compare with current minimum
            if (state.sortingArray[j] < state.sortingArray[minIdx]) {
                // Reset old minimum highlight
                resetMinimumHighlight(minIdx);

                // New minimum found
                minIdx = j;
                highlightMinimum(minIdx);
                SoundEngine.playTone(600, 0.1, 'triangle', 0.15);
            }

            // Reset scan highlight (but not the minimum marker)
            if (j !== minIdx) {
                resetBarColors([j]);
            }
        }

        // Swap minimum with the front of unsorted region
        if (minIdx !== i) {
            highlightBars([i, minIdx], CONFIG.colors.sortingSwap);
            SoundEngine.swap();
            state.sortingStats.swaps++;
            updateSortingStats();

            await swapBars(i, minIdx);
        }

        // Reset highlights
        resetMinimumHighlight(i);
        resetBarColors([minIdx]);

        // Mark position i as sorted (grows from left!)
        markAsSorted(i);
        SoundEngine.sorted();
    }

    // Mark last element as sorted
    if (state.sortingInProgress) {
        markAsSorted(n - 1);
    }

    state.sortingInProgress = false;
    document.getElementById('sortStatus').textContent = 'Complete!';
    showFeedback('🎉 Sorting Complete!', 'success');
    showEducation('Complete!', `${state.sortingStats.comparisons} comparisons, ${state.sortingStats.swaps} swaps`);
    SoundEngine.success();
}

// Main insertion sort algorithm with visualization
async function handleStartInsertionSort() {
    if (state.sortingArray.length === 0) {
        showFeedback('Generate an array first!', 'warning');
        return;
    }

    if (state.sortingInProgress && state.sortingPaused) {
        state.sortingPaused = false;
        document.getElementById('sortStatus').textContent = 'Sorting...';
        showFeedback('Resumed', 'info');
        return;
    }

    if (state.sortingInProgress) {
        showFeedback('Sort already in progress!', 'warning');
        return;
    }

    state.sortingInProgress = true;
    state.sortingPaused = false;
    state.sortingStats = { comparisons: 0, swaps: 0 };
    updateSortingStats();
    document.getElementById('sortStatus').textContent = 'Sorting...';

    showFeedback('Starting Insertion Sort...', 'info');
    showEducation('Insertion Sort', 'Picks each element and inserts it into its correct position in the sorted portion');

    // Update info panel
    const algoEl = document.getElementById('sortAlgorithm');
    const timeEl = document.getElementById('sortTimeComplexity');
    const titleEl = document.getElementById('sortAlgorithmTitle');
    if (algoEl) algoEl.textContent = 'Insertion Sort';
    if (timeEl) timeEl.textContent = 'O(n²)';
    if (titleEl) titleEl.textContent = 'Insertion Sort';

    const n = state.sortingArray.length;
    const delay = () => new Promise(r => setTimeout(r, 400 / CONFIG.sortingSpeed));

    // Pre-compute the fixed x-position for each slot index
    // Uses the same formula as createSortingBar
    const slotX = [];
    const barWidth = 18 / n - 0.2;
    for (let k = 0; k < n; k++) {
        slotX[k] = -9 + (k * (18 / n)) + barWidth / 2 + 0.1;
    }

    // Mark first element as sorted
    markAsSorted(0);

    for (let i = 1; i < n; i++) {
        // Check for pause
        while (state.sortingPaused) {
            await new Promise(r => setTimeout(r, 100));
            if (!state.sortingInProgress) return;
        }
        if (!state.sortingInProgress) return;

        const keyValue = state.sortingArray[i];
        const keyBar = state.sortingBars[i];

        // Lift the key bar up with cyan glow — "picked up"
        const keyBarMesh = keyBar.userData.barMesh;
        const cyanColor = new THREE.Color(0x06b6d4);
        gsap.to(keyBarMesh.material.color, {
            r: cyanColor.r, g: cyanColor.g, b: cyanColor.b, duration: 0.15
        });
        gsap.to(keyBarMesh.material.emissive, {
            r: cyanColor.r, g: cyanColor.g, b: cyanColor.b, duration: 0.15
        });
        gsap.to(keyBarMesh.material, { emissiveIntensity: 0.6, duration: 0.15 });
        gsap.to(keyBar.position, {
            y: 3, duration: 0.25 / CONFIG.sortingSpeed, ease: "power2.out"
        });

        await delay();

        // Shift larger elements to the right
        let j = i - 1;
        while (j >= 0) {
            // Check for pause
            while (state.sortingPaused) {
                await new Promise(r => setTimeout(r, 100));
                if (!state.sortingInProgress) return;
            }
            if (!state.sortingInProgress) return;

            state.sortingStats.comparisons++;
            updateSortingStats();
            SoundEngine.compare();

            // Highlight bar being compared
            highlightBars([j], CONFIG.colors.sortingCompare);
            await delay();

            if (state.sortingArray[j] > keyValue) {
                // Shift this bar one position to the right
                highlightBars([j], CONFIG.colors.sortingSwap);
                state.sortingStats.swaps++;
                updateSortingStats();

                const shiftDuration = 0.2 / CONFIG.sortingSpeed;

                // Animate to the FIXED slot position for j+1
                gsap.to(state.sortingBars[j].position, {
                    x: slotX[j + 1],
                    duration: shiftDuration,
                    ease: "power2.inOut"
                });

                await new Promise(r => setTimeout(r, shiftDuration * 1000));

                // Move in arrays
                state.sortingBars[j + 1] = state.sortingBars[j];
                state.sortingArray[j + 1] = state.sortingArray[j];
                state.sortingBars[j + 1].userData.index = j + 1;

                resetBarColors([j + 1]);
                SoundEngine.playTone(350 + j * 30, 0.08, 'sine', 0.1);

                j--;
            } else {
                resetBarColors([j]);
                break;
            }
        }

        // Insert key at position j+1
        const insertIdx = j + 1;

        // Place key bar and array entries
        state.sortingBars[insertIdx] = keyBar;
        state.sortingArray[insertIdx] = keyValue;
        keyBar.userData.index = insertIdx;

        // Drop the key into the fixed slot position
        gsap.to(keyBar.position, {
            x: slotX[insertIdx], y: 0,
            duration: 0.3 / CONFIG.sortingSpeed,
            ease: "bounce.out"
        });

        // Reset key color
        const origColor = new THREE.Color(keyBar.userData.originalColor);
        gsap.to(keyBarMesh.material.color, {
            r: origColor.r, g: origColor.g, b: origColor.b, duration: 0.2
        });
        gsap.to(keyBarMesh.material.emissive, {
            r: origColor.r, g: origColor.g, b: origColor.b, duration: 0.2
        });
        gsap.to(keyBarMesh.material, { emissiveIntensity: 0.2, duration: 0.2 });

        await new Promise(r => setTimeout(r, 300 / CONFIG.sortingSpeed));

        // Mark as sorted
        markAsSorted(i);
        SoundEngine.sorted();
    }

    state.sortingInProgress = false;
    document.getElementById('sortStatus').textContent = 'Complete!';
    showFeedback('🎉 Sorting Complete!', 'success');
    showEducation('Complete!', `${state.sortingStats.comparisons} comparisons, ${state.sortingStats.swaps} shifts`);
    SoundEngine.success();
}

// Pause sorting
function handlePauseSorting() {
    if (!state.sortingInProgress) {
        showFeedback('No sort in progress', 'info');
        return;
    }

    state.sortingPaused = !state.sortingPaused;
    document.getElementById('sortStatus').textContent = state.sortingPaused ? 'Paused' : 'Sorting...';
    showFeedback(state.sortingPaused ? 'Paused' : 'Resumed', 'info');
}

// Clear sorting visualization
function handleSortingClear(silent = false) {
    state.sortingInProgress = false;
    state.sortingPaused = false;

    // Remove all bars
    state.sortingBars.forEach(bar => {
        gsap.to(bar.scale, {
            x: 0, y: 0, z: 0,
            duration: 0.2,
            onComplete: () => sortingContainer.remove(bar)
        });
    });

    state.sortingBars = [];
    state.sortingArray = [];
    state.sortingStats = { comparisons: 0, swaps: 0 };
    updateSortingStats();
    document.getElementById('sortStatus').textContent = 'Ready';

    if (!silent) {
        showFeedback('Cleared', 'info');
    }
}

// Sorting settings helpers
function updateArraySizeDisplay(value) {
    document.getElementById('arraySizeDisplay').textContent = value;
    CONFIG.sortingArraySize = parseInt(value);
}

function updateSortSpeedDisplay(value) {
    document.getElementById('sortSpeedDisplay').textContent = value + 'x';
    CONFIG.sortingSpeed = parseFloat(value);
}

// === UI Helpers ===
function setMode(newMode) {
    // Hide current objects
    state.stack.forEach(i => { if (i.mesh) i.mesh.visible = false; });
    state.queue.forEach(i => { if (i.mesh) i.mesh.visible = false; });

    state.mode = newMode;

    // Reset all container visibility (with null checks)
    if (stackContainer) stackContainer.visible = false;
    if (queueConveyor) queueConveyor.visible = false;
    if (treeContainer) treeContainer.visible = false;
    if (sortingContainer) sortingContainer.visible = false;

    if (newMode === 'stack') {
        if (stackContainer) stackContainer.visible = true;
        state.stack.forEach(i => { if (i.mesh) i.mesh.visible = true; });
        gsap.to(camera.position, { x: -6, y: 15, z: 20, duration: 1, ease: "power2.inOut" });
    } else if (newMode === 'queue') {
        if (queueConveyor) queueConveyor.visible = true;
        state.queue.forEach(i => { if (i.mesh) i.mesh.visible = true; });
        gsap.to(camera.position, { x: 0, y: 12, z: 20, duration: 1, ease: "power2.inOut" });
    } else if (newMode === 'tree') {
        if (treeContainer) treeContainer.visible = true;
        gsap.to(camera.position, { x: 0, y: 10, z: 28, duration: 1, ease: "power2.inOut" });
    } else if (newMode === 'sorting') {
        if (sortingContainer) sortingContainer.visible = true;
        gsap.to(camera.position, { x: 0, y: 18, z: 22, duration: 1, ease: "power2.inOut" });
    }

    document.querySelectorAll('.mode-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById(newMode + 'Mode')?.classList.add('active');

    // Operations visibility (with null safety)
    const stackOps = document.getElementById('stackOperations');
    const queueOps = document.getElementById('queueOperations');
    const treeOps = document.getElementById('treeOperations');
    const sortingOps = document.getElementById('sortingOperations');

    if (stackOps) stackOps.style.display = newMode === 'stack' ? 'grid' : 'none';
    if (queueOps) queueOps.style.display = newMode === 'queue' ? 'grid' : 'none';
    if (treeOps) treeOps.style.display = newMode === 'tree' ? 'grid' : 'none';
    if (sortingOps) sortingOps.style.display = newMode === 'sorting' ? 'grid' : 'none';

    // Stack-specific sections (demos, status) - only show for stack mode
    const stackDemos = document.getElementById('stackDemos');
    const stackStatus = document.getElementById('stackStatus');
    if (stackDemos) stackDemos.style.display = newMode === 'stack' ? 'block' : 'none';
    if (stackStatus) stackStatus.style.display = newMode === 'stack' ? 'block' : 'none';

    // Input section (Value input + Capacity) - hide for sorting mode
    const inputSection = document.getElementById('inputSection');
    if (inputSection) inputSection.style.display = newMode === 'sorting' ? 'none' : 'block';

    // Capacity slider - only for stack/queue (not tree or sorting)
    const capacitySection = document.getElementById('capacitySection');
    if (capacitySection) capacitySection.style.display =
        (newMode === 'tree' || newMode === 'sorting') ? 'none' : 'block';

    // Tree-specific sections
    const treeSettings = document.getElementById('treeSettings');
    const treeInfo = document.getElementById('treeInfo');
    if (treeSettings) treeSettings.style.display = newMode === 'tree' ? 'block' : 'none';
    if (treeInfo) treeInfo.style.display = newMode === 'tree' ? 'block' : 'none';

    // Sorting-specific sections
    const sortingSettings = document.getElementById('sortingSettings');
    const sortingInfo = document.getElementById('sortingInfo');
    if (sortingSettings) sortingSettings.style.display = newMode === 'sorting' ? 'block' : 'none';
    if (sortingInfo) sortingInfo.style.display = newMode === 'sorting' ? 'block' : 'none';

    // Info panels
    const stackInfo = document.getElementById('stackInfo');
    const queueInfo = document.getElementById('queueInfo');
    if (stackInfo) stackInfo.style.display = newMode === 'stack' ? 'block' : 'none';
    if (queueInfo) queueInfo.style.display = newMode === 'queue' ? 'block' : 'none';

    // Update tree stats when switching to tree mode
    if (newMode === 'tree') {
        updateTreeInfo();
    }

    // Update sorting stats when switching to sorting mode
    if (newMode === 'sorting') {
        updateSortingStats();
    }

    updateUI();
}

// === Capacity Slider ===
function updateCapacityDisplay(value) {
    document.getElementById('capacityDisplay').textContent = value;
}

function updateCapacity(value) {
    const newCapacity = parseInt(value);

    // Check if current stack size exceeds new capacity
    if (state.stack.length > newCapacity) {
        showFeedback(`Clear stack first (has ${state.stack.length} items)`, 'error');
        SoundEngine.error();
        // Reset slider to current max
        document.getElementById('capacitySlider').value = CONFIG.maxSize;
        updateCapacityDisplay(CONFIG.maxSize);
        return;
    }

    CONFIG.maxSize = newCapacity;
    document.getElementById('capacityValue').textContent = newCapacity;
    updateStackStatus();
    showFeedback(`Capacity set to ${newCapacity}`, 'success');
}

// Update tree info panel
function updateTreeInfo() {
    document.getElementById('treeHeight').textContent = bst.getHeight();
    document.getElementById('treeNodeCount').textContent = bst.nodeCount;
    document.getElementById('treeLeafCount').textContent = bst.getLeafCount();

    const min = bst.getMin();
    const max = bst.getMax();
    document.getElementById('treeMin').textContent = min !== null ? min : '-';
    document.getElementById('treeMax').textContent = max !== null ? max : '-';
}

function updateUI() {
    const stackItems = document.getElementById('stackItems');
    if (stackItems) {
        stackItems.innerHTML = '';
        [...state.stack].reverse().forEach((item, idx) => {
            const div = document.createElement('div');
            div.className = 'data-item';
            div.innerHTML = `<strong>${item.value}</strong> ${idx === 0 ? '← TOP' : ''}`;
            stackItems.appendChild(div);
        });
    }

    const queueItems = document.getElementById('queueItems');
    if (queueItems) {
        queueItems.innerHTML = '';
        state.queue.forEach((item, idx) => {
            const div = document.createElement('div');
            div.className = 'data-item';
            let label = '';
            if (idx === 0) label = '← FRONT';
            if (idx === state.queue.length - 1) label += ' REAR →';
            div.innerHTML = `<strong>${item.value}</strong> ${label}`;
            queueItems.appendChild(div);
        });
    }

    const len = state.mode === 'stack' ? state.stack.length : state.mode === 'queue' ? state.queue.length : 0;
    document.getElementById('sizeValue').textContent = len;
}

function getInputValue() {
    const input = document.getElementById('inputValue');
    let val = input.value.trim();
    if (!val) val = String.fromCharCode(65 + Math.floor(Math.random() * 26));
    input.value = '';
    return val;
}

function showFeedback(msg, type = 'info') {
    const card = document.getElementById('visualizerMessage');
    if (!card) return;
    card.textContent = msg;
    card.className = 'message-card active';
    card.style.borderColor = type === 'error' ? '#ef4444' : type === 'success' ? '#10b981' : type === 'warning' ? '#f59e0b' : '#3b82f6';
    setTimeout(() => card.classList.remove('active'), 2500);
}

function showEducation(title, desc) {
    let eduCard = document.getElementById('eduCard');
    if (!eduCard) {
        eduCard = document.createElement('div');
        eduCard.id = 'eduCard';
        eduCard.className = 'edu-message-card';
        document.body.appendChild(eduCard);
    }
    eduCard.innerHTML = `<strong>${title}</strong><br>${desc}`;
    eduCard.classList.add('active');
    setTimeout(() => eduCard.classList.remove('active'), 4000);
}

function handleSize() {
    const len = state.mode === 'stack' ? state.stack.length : state.queue.length;
    showFeedback(`Size: ${len}`, 'info');
}

// Alias for queue size button
function handleQueueSize() { handleSize(); }

// === Responsive Sidebar Toggle ===
function toggleSidebar() {
    const sidebar = document.querySelector('.controls-sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (sidebar) sidebar.classList.toggle('open');
    if (overlay) overlay.classList.toggle('active');
}
