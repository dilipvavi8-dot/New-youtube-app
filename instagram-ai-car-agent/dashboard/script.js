// Hyd Posh Ammai | 3D Dashboard Engine
const API_BASE = "http://127.0.0.1:8000/api";

let scene, camera, renderer, starField;
let currentView = "network"; // "network" or "car"
let raycaster, mouse;
let container;

// 3D Object Groups
let networkGroup, carGroup, gridFloor;

// Easing target positions for smooth camera animation
const cameraTargets = {
    network: {
        pos: new THREE.Vector3(0, 4.5, 9.5),
        lookAt: new THREE.Vector3(0, 0, 0)
    },
    car: {
        pos: new THREE.Vector3(2.5, 1.8, 6.5),
        lookAt: new THREE.Vector3(0, 0.4, 0)
    }
};

let activeCamPos = new THREE.Vector3().copy(cameraTargets.network.pos);
let activeCamLookAt = new THREE.Vector3().copy(cameraTargets.network.lookAt);

// Agent definitions mapping 11 Orchestrators
const AGENTS_DATA = {
    manager: {
        id: "manager",
        name: "Manager Agent",
        num: "01",
        tier: "COMMAND",
        desc: "Orchestrates the entire multi-agent loop, synchronizing tasks and coordinating deliverables.",
        pos: new THREE.Vector3(0, 0, 0),
        mesh: null,
        light: null
    },
    tl: {
        id: "tl",
        name: "TL Agent",
        num: "02",
        tier: "COMMAND",
        desc: "Reviews generation outputs, validates code quality, and ensures strict system alignment.",
        pos: new THREE.Vector3(-3.2, 0.5, -2.0),
        mesh: null,
        light: null
    },
    trends: {
        id: "trends",
        name: "Trend Research",
        num: "03",
        tier: "CREATIVE",
        desc: "Scrapes and parses trending hyper-local topics, luxury car lifestyle formats in Hyderabad.",
        pos: new THREE.Vector3(-1.8, 0, -3.5),
        mesh: null,
        light: null
    },
    concept: {
        id: "concept",
        name: "Car Concept",
        num: "04",
        tier: "CREATIVE",
        desc: "Formulates visual styling briefs, vehicle specifications, and aesthetic directives.",
        pos: new THREE.Vector3(0.5, -0.3, -3.8),
        mesh: null,
        light: null
    },
    image: {
        id: "image",
        name: "Image Generation",
        num: "05",
        tier: "CREATIVE",
        desc: "Generates high-contrast cinematic photographs using Flux and stable diffusion pipelines.",
        pos: new THREE.Vector3(2.2, 0, -3.0),
        mesh: null,
        light: null
    },
    video: {
        id: "video",
        name: "Video Generation",
        num: "06",
        tier: "CREATIVE",
        desc: "Applies motion diffusion models to keyframe imagery, editing dynamic Instagram Reels.",
        pos: new THREE.Vector3(3.5, 0.4, -1.2),
        mesh: null,
        light: null
    },
    telugu: {
        id: "telugu",
        name: "Telugu Script",
        num: "07",
        tier: "LOCALIZATION",
        desc: "Translates and localization script templates. Triggers Telugu voice-overs and subtitles.",
        pos: new THREE.Vector3(3.2, -0.2, 1.2),
        mesh: null,
        light: null
    },
    caption: {
        id: "caption",
        name: "Caption & Hashtag",
        num: "08",
        tier: "LOCALIZATION",
        desc: "Drafts descriptions, targeting hashtags, and local audience hooks.",
        pos: new THREE.Vector3(2.0, 0.3, 3.2),
        mesh: null,
        light: null
    },
    compliance: {
        id: "compliance",
        name: "Compliance Review",
        num: "09",
        tier: "GOVERNANCE",
        desc: "Audits outputs against Meta community guidelines and safety rules.",
        pos: new THREE.Vector3(-0.5, 0, 3.8),
        mesh: null,
        light: null
    },
    analytics: {
        id: "analytics",
        name: "Analytics Agent",
        num: "10",
        tier: "GOVERNANCE",
        desc: "Monitors published content metrics, tracking growth data and audience feedback loop.",
        pos: new THREE.Vector3(-2.2, -0.4, 2.8),
        mesh: null,
        light: null
    },
    marketing: {
        id: "marketing",
        name: "Marketing Strategy",
        num: "11",
        tier: "COMMAND",
        desc: "Plans optimization scheduling, post frequency, and aligns visual topics to demographic trends.",
        pos: new THREE.Vector3(-3.5, 0.2, 0.5),
        mesh: null,
        light: null
    }
};

const networkConnections = [
    { from: "manager", to: "tl" },
    { from: "manager", to: "trends" },
    { from: "manager", to: "marketing" },
    { from: "trends", to: "concept" },
    { from: "concept", to: "image" },
    { from: "image", to: "video" },
    { from: "video", to: "telugu" },
    { from: "video", to: "caption" },
    { from: "telugu", to: "compliance" },
    { from: "caption", to: "compliance" },
    { from: "compliance", to: "tl" },
    { from: "marketing", to: "manager" },
    { from: "analytics", to: "marketing" }
];

// Data Flow Particles
const dataParticles = [];

// Selected Agent
let selectedAgentId = null;

// Cyber Car Object Reference for rotation
let cyberCar = null;

function init3D() {
    container = document.getElementById('three-container');
    if (!container) return;

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x030308, 0.06);

    camera = new THREE.PerspectiveCamera(55, container.clientWidth / container.clientHeight, 0.1, 100);
    camera.position.copy(activeCamPos);
    camera.lookAt(activeCamLookAt);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);

    // Raycasting & Mouse Setup
    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.12);
    scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0x00f2ff, 1.5);
    dirLight1.position.set(5, 12, 8);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0xff007f, 1.0);
    dirLight2.position.set(-6, 8, -6);
    scene.add(dirLight2);

    const floorGridLight = new THREE.PointLight(0x7a22ff, 2.5, 20);
    floorGridLight.position.set(0, 0.1, 0);
    scene.add(floorGridLight);

    // Initial groups
    networkGroup = new THREE.Group();
    carGroup = new THREE.Group();
    scene.add(networkGroup);
    scene.add(carGroup);

    // Build components
    buildNetworkView();
    buildCyberCarView();
    buildEnvironment();

    // Set initial view visibility
    toggleViewVisibility();

    // Listeners
    window.addEventListener('resize', onWindowResize);
    container.addEventListener('click', onCanvasClick);
    container.addEventListener('mousemove', onCanvasMouseMove);

    // Bind DOM tab controls
    const tabNetwork = document.getElementById("btn-view-network");
    const tabCar = document.getElementById("btn-view-car");
    
    if (tabNetwork) {
        tabNetwork.addEventListener('click', () => switchView("network"));
    }
    if (tabCar) {
        tabCar.addEventListener('click', () => switchView("car"));
    }

    const closeOverlayBtn = document.getElementById("btn-close-overlay");
    if (closeOverlayBtn) {
        closeOverlayBtn.addEventListener('click', closeAgentOverlay);
    }

    // Bind left sidebar cards clicking
    const agentCards = document.querySelectorAll(".agent-card");
    agentCards.forEach(card => {
        card.addEventListener('click', () => {
            const agentId = card.getAttribute('data-agent');
            selectAgent(agentId);
        });
    });

    animate();
}

function buildEnvironment() {
    // Holographic grid floor
    gridFloor = new THREE.GridHelper(80, 85, 0x7a22ff, 0x111126);
    gridFloor.position.y = -0.5;
    scene.add(gridFloor);

    // Cyber space particles
    const starCount = 200;
    const starGeometry = new THREE.BufferGeometry();
    const starPositions = new Float32Array(starCount * 3);

    for (let i = 0; i < starCount; i++) {
        starPositions[i * 3] = (Math.random() - 0.5) * 30;
        starPositions[i * 3 + 1] = Math.random() * 8 - 1;
        starPositions[i * 3 + 2] = (Math.random() - 0.8) * 45;
    }

    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMaterial = new THREE.PointsMaterial({
        color: 0x00f2ff,
        size: 0.06,
        transparent: true,
        opacity: 0.6
    });

    starField = new THREE.Points(starGeometry, starMaterial);
    scene.add(starField);
}

function buildNetworkView() {
    // 1. Create nodes representing 11 Agents
    for (const key in AGENTS_DATA) {
        const agent = AGENTS_DATA[key];
        const isManager = key === "manager";
        
        // Node Geometry
        const geom = isManager ? 
            new THREE.IcosahedronGeometry(0.35, 1) : 
            new THREE.SphereGeometry(0.24, 16, 16);
        
        // Node Material
        const mat = new THREE.MeshPhongMaterial({
            color: isManager ? 0x7a22ff : 0x00f2ff,
            emissive: isManager ? 0x220555 : 0x002e3b,
            shininess: 100,
            flatShading: true
        });

        const mesh = new THREE.Mesh(geom, mat);
        mesh.position.copy(agent.pos);
        mesh.userData = { agentId: agent.id };
        networkGroup.add(mesh);
        agent.mesh = mesh;

        // Visual Ring Orbit
        const ringGeom = new THREE.RingGeometry(0.32, 0.36, 16);
        const ringMat = new THREE.MeshBasicMaterial({
            color: 0xff007f,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.3,
            wireframe: true
        });
        const ring = new THREE.Mesh(ringGeom, ringMat);
        ring.rotation.x = Math.PI / 2;
        mesh.add(ring);

        // Local pulsing light
        const light = new THREE.PointLight(isManager ? 0x7a22ff : 0x00f2ff, 0, 3);
        mesh.add(light);
        agent.light = light;
    }

    // 2. Render line connections
    networkConnections.forEach(conn => {
        const fromAgent = AGENTS_DATA[conn.from];
        const toAgent = AGENTS_DATA[conn.to];
        if (!fromAgent || !toAgent) return;

        const points = [];
        points.push(fromAgent.pos);
        
        // Add a slight curve elevation
        const midPoint = new THREE.Vector3().addVectors(fromAgent.pos, toAgent.pos).multiplyScalar(0.5);
        midPoint.y += 0.3; // arch height
        points.push(midPoint);
        points.push(toAgent.pos);

        const curve = new THREE.QuadraticBezierCurve3(fromAgent.pos, midPoint, toAgent.pos);
        const curvePoints = curve.getPoints(12);

        const lineGeom = new THREE.BufferGeometry().setFromPoints(curvePoints);
        const lineMat = new THREE.LineBasicMaterial({
            color: 0x7a22ff,
            transparent: true,
            opacity: 0.28
        });

        const line = new THREE.Line(lineGeom, lineMat);
        networkGroup.add(line);
        
        // Store curve on connection to use for particle traversal
        conn.curve = curve;
    });
}

function buildCyberCarView() {
    cyberCar = new THREE.Group();
    cyberCar.position.set(0, 0.1, 0);

    const bodyMat = new THREE.MeshPhongMaterial({
        color: 0x070710,
        shininess: 90,
        specular: 0x00f2ff,
        flatShading: true
    });
    const glowCyanMat = new THREE.MeshBasicMaterial({ color: 0x00f2ff });
    const glowPinkMat = new THREE.MeshBasicMaterial({ color: 0xff007f });
    const wheelMat = new THREE.MeshPhongMaterial({ color: 0x111116, flatShading: true });

    // Chassis body
    const baseBody = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.35, 1.15), bodyMat);
    baseBody.position.y = 0.2;
    cyberCar.add(baseBody);

    // Front wedge nose
    const noseGeom = new THREE.BoxGeometry(0.7, 0.16, 1.15);
    const nose = new THREE.Mesh(noseGeom, bodyMat);
    nose.position.set(1.2, 0.12, 0);
    cyberCar.add(nose);

    // Gloss cockpit
    const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.35, 0.8),
        new THREE.MeshPhongMaterial({
            color: 0x00f2ff,
            transparent: true,
            opacity: 0.45,
            shininess: 100
        })
    );
    cabin.position.set(-0.25, 0.5, 0);
    cyberCar.add(cabin);

    // Spoiler wings
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 1.35), bodyMat);
    wing.position.set(-1.05, 0.6, 0);
    cyberCar.add(wing);

    const supportL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.08), bodyMat);
    supportL.position.set(-0.95, 0.4, 0.4);
    const supportR = supportL.clone();
    supportR.position.z = -0.4;
    cyberCar.add(supportL);
    cyberCar.add(supportR);

    // Headlights (LED strips)
    const ledL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.22), glowCyanMat);
    ledL.position.set(1.5, 0.14, 0.4);
    const ledR = ledL.clone();
    ledR.position.z = -0.4;
    cyberCar.add(ledL);
    cyberCar.add(ledR);

    // Neon Underglow
    const underglow = new THREE.PointLight(0x00f2ff, 3.5, 5);
    underglow.position.set(0, -0.1, 0);
    cyberCar.add(underglow);

    // Wheels
    const addCarWheel = (x, z) => {
        const wheelGroup = new THREE.Group();
        const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 12), wheelMat);
        cylinder.rotation.x = Math.PI / 2;
        wheelGroup.add(cylinder);

        // Rim Accent
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.23, 6), new THREE.MeshBasicMaterial({
            color: 0xff007f,
            wireframe: true
        }));
        rim.rotation.x = Math.PI / 2;
        wheelGroup.add(rim);

        wheelGroup.position.set(x, 0.16, z);
        cyberCar.add(wheelGroup);
    };

    addCarWheel(0.65, 0.6);
    addCarWheel(0.65, -0.6);
    addCarWheel(-0.65, 0.6);
    addCarWheel(-0.65, -0.6);

    carGroup.add(cyberCar);
}

function switchView(viewName) {
    if (currentView === viewName) return;
    currentView = viewName;

    // Update active tab buttons
    const btnNetwork = document.getElementById("btn-view-network");
    const btnCar = document.getElementById("btn-view-car");
    const hudContainer = document.getElementById("car-stats-hud-container");

    if (viewName === "network") {
        btnNetwork.classList.add("active");
        btnCar.classList.remove("active");
        if (hudContainer) hudContainer.classList.add("hidden");
    } else {
        btnNetwork.classList.remove("active");
        btnCar.classList.add("active");
        if (hudContainer) hudContainer.classList.remove("hidden");
        // Auto-close agent overlay when exiting network view
        closeAgentOverlay();
    }

    toggleViewVisibility();

    // Reset camera target smoothing
    activeCamPos.copy(cameraTargets[viewName].pos);
    activeCamLookAt.copy(cameraTargets[viewName].lookAt);
}

function toggleViewVisibility() {
    if (currentView === "network") {
        networkGroup.visible = true;
        carGroup.visible = false;
        gridFloor.position.y = -0.5;
    } else {
        networkGroup.visible = false;
        carGroup.visible = true;
        gridFloor.position.y = -0.05;
    }
}

function spawnParticleAlongConnection(connection) {
    if (!connection || !connection.curve) return;

    // Particle mesh
    const pGeom = new THREE.SphereGeometry(0.06, 8, 8);
    const pMat = new THREE.MeshBasicMaterial({ color: 0x00f2ff });
    const pMesh = new THREE.Mesh(pGeom, pMat);
    networkGroup.add(pMesh);

    dataParticles.push({
        mesh: pMesh,
        curve: connection.curve,
        progress: 0,
        speed: 0.008 + Math.random() * 0.006
    });
}

function selectAgent(agentId) {
    if (!agentId || !AGENTS_DATA[agentId]) return;
    
    selectedAgentId = agentId;
    const agent = AGENTS_DATA[agentId];

    // Highlight sidebar card
    const cards = document.querySelectorAll(".agent-card");
    cards.forEach(card => {
        if (card.getAttribute('data-agent') === agentId) {
            card.classList.add("active");
            card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else {
            card.classList.remove("active");
        }
    });

    // Populate Overlay HUD
    const overlay = document.getElementById("agent-info-overlay-panel");
    const labelNum = document.getElementById("overlay-agent-num");
    const labelName = document.getElementById("overlay-agent-name");
    const labelDesc = document.getElementById("overlay-agent-desc");
    const labelStatus = document.getElementById("overlay-agent-status");

    if (overlay && labelName) {
        labelNum.textContent = agent.num;
        labelName.textContent = agent.name;
        labelDesc.textContent = agent.desc;

        // Fetch current status from sidebar card
        const cardEl = document.querySelector(`.agent-card[data-agent="${agentId}"]`);
        let statusText = "Idle";
        let statusClass = "status-idle";
        
        if (cardEl) {
            if (cardEl.classList.contains('active')) {
                statusText = "Active Coordination";
                statusClass = "status-active";
            } else if (cardEl.classList.contains('running')) {
                statusText = "Processing Output";
                statusClass = "status-running";
            } else if (cardEl.classList.contains('done')) {
                statusText = "Phase Complete";
                statusClass = "status-done";
            }
        }
        
        labelStatus.textContent = statusText;
        labelStatus.className = "stat-val text-glow " + statusClass;
        
        overlay.classList.remove("hidden");
    }

    // Force network view
    switchView("network");

    // Camera targets node position
    activeCamLookAt.copy(agent.pos);
    activeCamPos.set(agent.pos.x, agent.pos.y + 2.0, agent.pos.z + 4.5);
}

function closeAgentOverlay() {
    selectedAgentId = null;
    const overlay = document.getElementById("agent-info-overlay-panel");
    if (overlay) {
        overlay.classList.add("hidden");
    }

    // Reset card active styles
    const cards = document.querySelectorAll(".agent-card");
    cards.forEach(card => card.classList.remove("active"));

    // Reset camera target
    activeCamPos.copy(cameraTargets.network.pos);
    activeCamLookAt.copy(cameraTargets.network.lookAt);
}

function onCanvasClick(e) {
    if (currentView !== "network") return;

    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(networkGroup.children);

    // Find first node mesh hit
    let hitNode = null;
    for (let i = 0; i < intersects.length; i++) {
        if (intersects[i].object.userData && intersects[i].object.userData.agentId) {
            hitNode = intersects[i].object;
            break;
        }
    }

    if (hitNode) {
        selectAgent(hitNode.userData.agentId);
    }
}

function onCanvasMouseMove(e) {
    if (currentView !== "network") return;

    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(networkGroup.children);

    let isHovering = false;
    for (let i = 0; i < intersects.length; i++) {
        if (intersects[i].object.userData && intersects[i].object.userData.agentId) {
            isHovering = true;
            break;
        }
    }
    
    container.style.cursor = isHovering ? "pointer" : "grab";
}

function onWindowResize() {
    if (!camera || !renderer || !container) return;
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
}

function animate() {
    requestAnimationFrame(animate);

    const time = Date.now() * 0.002;

    // Smoothly interpolate camera position and lookAt target
    camera.position.lerp(activeCamPos, 0.06);
    
    // We update lookAt based on a lerping vector
    const currentLookAt = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const targetDirection = new THREE.Vector3().subVectors(activeCamLookAt, camera.position).normalize();
    currentLookAt.lerp(targetDirection, 0.06);
    const targetFocus = new THREE.Vector3().addVectors(camera.position, currentLookAt);
    camera.lookAt(targetFocus);

    // --- Network View Animations ---
    if (currentView === "network") {
        // Rotate nodes gently
        for (const key in AGENTS_DATA) {
            const mesh = AGENTS_DATA[key].mesh;
            if (mesh) {
                mesh.rotation.y = time * 0.4;
                
                // Active / Running state adds hover breathing
                const cardEl = document.querySelector(`.agent-card[data-agent="${key}"]`);
                if (cardEl && (cardEl.classList.contains('active') || cardEl.classList.contains('running'))) {
                    mesh.position.y = AGENTS_DATA[key].pos.y + Math.sin(time * 3 + mesh.position.x) * 0.12;
                    // Intensely rotate outer ring
                    mesh.children[0].rotation.z += 0.04;
                    mesh.children[0].scale.setScalar(1.0 + Math.abs(Math.sin(time * 5)) * 0.15);
                    // Light up node
                    if (AGENTS_DATA[key].light) AGENTS_DATA[key].light.intensity = 2.0;
                } else {
                    mesh.position.y = AGENTS_DATA[key].pos.y;
                    mesh.children[0].rotation.z += 0.005;
                    mesh.children[0].scale.setScalar(1.0);
                    if (AGENTS_DATA[key].light) AGENTS_DATA[key].light.intensity = 0;
                }
            }
        }

        // Randomly spawn data transfer particles along connections if pipeline active
        if (Math.random() < 0.04 && dataParticles.length < 25) {
            const randConn = networkConnections[Math.floor(Math.random() * networkConnections.length)];
            const fromCard = document.querySelector(`.agent-card[data-agent="${randConn.from}"]`);
            // Only fire particles from active/running/done nodes to simulate live traffic
            if (fromCard && !fromCard.classList.contains('idle')) {
                spawnParticleAlongConnection(randConn);
            }
        }

        // Move Data Particles
        for (let i = dataParticles.length - 1; i >= 0; i--) {
            const p = dataParticles[i];
            p.progress += p.speed;
            
            if (p.progress >= 1.0) {
                // Remove mesh from scene and array
                networkGroup.remove(p.mesh);
                dataParticles.splice(i, 1);
            } else {
                // Position along curve
                const pos = p.curve.getPointAt(p.progress);
                p.mesh.position.copy(pos);
            }
        }

        // Rotate grid floor slowly
        gridFloor.rotation.y = time * 0.02;
    }

    // --- Cyber Car View Animations ---
    if (currentView === "car") {
        if (cyberCar) {
            // Hover vertical motion
            cyberCar.position.y = 0.1 + Math.sin(time * 1.5) * 0.06;
            cyberCar.rotation.z = Math.cos(time * 0.7) * 0.015;

            // Spin wheels
            cyberCar.children.forEach(child => {
                if (child instanceof THREE.Group) { // Wheels groups
                    child.rotation.z -= 0.12;
                }
            });
        }

        // Speed Lines Motion
        const positions = starField.geometry.attributes.position.array;
        for (let i = 0; i < positions.length; i += 3) {
            positions[i + 2] += 0.32; // Forward velocity
            if (positions[i + 2] > 12) {
                positions[i + 2] = -40;
                positions[i] = (Math.random() - 0.5) * 30;
                positions[i + 1] = Math.random() * 8 - 1;
            }
        }
        starField.geometry.attributes.position.needsUpdate = true;

        // Move Floor Grid backwards to create motion
        gridFloor.position.z += 0.22;
        if (gridFloor.position.z > 2.5) {
            gridFloor.position.z = 0;
        }
    }

    renderer.render(scene, camera);
}

// --- Live Dashboard Integration API bindings ---

function setSystemStatus(text, statusClass) {
    const badge = document.querySelector('.status-badge');
    const statusText = document.getElementById('status-text');
    if (badge && statusText) {
        statusText.textContent = text;
        if (statusClass === 'error-color') {
            badge.classList.add('error-color');
        } else {
            badge.classList.remove('error-color');
        }
    }
}

function replaceLogs(logs) {
    const container = document.getElementById('log-container');
    if (!container) return;
    container.innerHTML = '';

    logs.slice(-25).forEach((line, idx, arr) => {
        const entry = document.createElement('div');
        entry.className = 'log-entry' + (idx === arr.length - 1 ? ' active' : '');
        entry.textContent = line;

        // Color coding
        if (line.includes('[SYSTEM]')) {
            entry.classList.add('log-system');
        } else if (line.includes('[AUTH]')) {
            entry.classList.add('log-auth');
        } else if (line.includes('[ERROR]') || line.includes('[FAILED]')) {
            entry.classList.add('log-error');
        } else if (line.includes('[SUCCESS]')) {
            entry.classList.add('log-success');
        } else if (line.includes('[AGENT]') || line.includes('[TRENDS]') || line.includes('[IMAGE]') || line.includes('[VIDEO]') || line.includes('[SCRIPT]') || line.includes('[PUBLISH]')) {
            entry.classList.add('log-agent');
        } else {
            entry.classList.add('log-system');
        }

        container.appendChild(entry);
    });

    container.scrollTop = container.scrollHeight;
}

function addUiLog(message) {
    const container = document.getElementById('log-container');
    if (!container) return;
    const entry = document.createElement('div');
    entry.className = 'log-entry active log-agent';
    entry.textContent = `[UI] ${message}`;
    container.appendChild(entry);
    container.scrollTop = container.scrollHeight;
}

function updateInsights(stats) {
    const publishedEl = document.getElementById('stat-published');
    const pendingEl = document.getElementById('stat-pending');
    const failedEl = document.getElementById('stat-failed');

    if (publishedEl) publishedEl.textContent = stats.published_posts;
    if (pendingEl) pendingEl.textContent = stats.pending_posts;
    if (failedEl) failedEl.textContent = stats.failed_posts;
}

function updateRecentPosts(posts) {
    const container = document.querySelector('.post-preview-container');
    if (!container) return;
    container.innerHTML = '';

    if (!posts || posts.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'post-preview-item';
        empty.textContent = 'No published posts yet';
        container.appendChild(empty);
        return;
    }

    posts.slice(0, 2).forEach(post => {
        const item = document.createElement('div');
        item.className = 'post-preview-item';
        const dateStr = post.published_at ? new Date(post.published_at).toLocaleTimeString() : 'Unknown';
        const code = post.instagram_code || 'Pending';
        item.innerHTML = `<strong>${post.id || 'Post'}</strong> • ${post.media_type || 'Image'} • Code: ${code} <br><small style="color: var(--accent-cyan);">${dateStr}</small>`;
        container.appendChild(item);
    });
}

function updateAgentCards(agentData) {
    const cards = document.querySelectorAll('.agent-card');
    
    // Reset cards status
    cards.forEach(card => {
        card.className = 'agent-card idle';
        const fill = card.querySelector('.progress-bar .fill');
        if (fill) fill.style.width = '0%';
        const status = card.querySelector('.agent-status');
        if (status) {
            const role = card.getAttribute('data-agent');
            if (role === 'manager') status.textContent = 'Waiting to orchestrate';
            else if (role === 'tl') status.textContent = 'System verified';
            else if (role === 'trends') status.textContent = 'Monitoring feeds';
            else status.textContent = 'Idle';
        }
    });

    // Reactivate according to outbox status
    if (agentData.selected_pending_media) {
        const activeRoles = ['manager', 'tl', 'compliance'];
        activeRoles.forEach(role => {
            const card = document.querySelector(`.agent-card[data-agent="${role}"]`);
            if (card) {
                card.className = 'agent-card active';
                const fill = card.querySelector('.progress-bar .fill');
                if (fill) fill.style.width = '100%';
                const status = card.querySelector('.agent-status');
                if (role === 'manager') status.textContent = 'Active Orchestration';
                if (role === 'tl') status.textContent = 'Ready to publish';
                if (role === 'compliance') status.textContent = 'Passed Review';
            }
        });
    }

    // Set complete status for creative/production stages if files exist
    if (agentData.latest_image) {
        const doneRoles = ['trends', 'concept', 'image'];
        doneRoles.forEach(role => {
            const card = document.querySelector(`.agent-card[data-agent="${role}"]`);
            if (card) {
                card.className = 'agent-card done';
                const fill = card.querySelector('.progress-bar .fill');
                if (fill) fill.style.width = '100%';
                const status = card.querySelector('.agent-status');
                if (role === 'trends') status.textContent = 'Hyd Trends Scraped';
                if (role === 'concept') status.textContent = 'Posh Car Defined';
                if (role === 'image') status.textContent = 'Image Generated';
            }
        });
    }
    if (agentData.latest_video) {
        const doneRoles = ['video', 'telugu', 'caption'];
        doneRoles.forEach(role => {
            const card = document.querySelector(`.agent-card[data-agent="${role}"]`);
            if (card) {
                card.className = 'agent-card done';
                const fill = card.querySelector('.progress-bar .fill');
                if (fill) fill.style.width = '100%';
                const status = card.querySelector('.agent-status');
                if (role === 'video') status.textContent = 'Reel Anim Complete';
                if (role === 'telugu') status.textContent = 'TTS Dub Complete';
                if (role === 'caption') status.textContent = 'Hashtags Ready';
            }
        });
    }

    // Also update detail overlay if currently opened
    if (selectedAgentId) {
        const overlayStatus = document.getElementById("overlay-agent-status");
        const activeCard = document.querySelector(`.agent-card[data-agent="${selectedAgentId}"]`);
        if (overlayStatus && activeCard) {
            let statusText = "Idle";
            let statusClass = "status-idle";
            if (activeCard.classList.contains('active')) {
                statusText = "Active Coordination";
                statusClass = "status-active";
            } else if (activeCard.classList.contains('running')) {
                statusText = "Processing Output";
                statusClass = "status-running";
            } else if (activeCard.classList.contains('done')) {
                statusText = "Phase Complete";
                statusClass = "status-done";
            }
            overlayStatus.textContent = statusText;
            overlayStatus.className = "stat-val text-glow " + statusClass;
        }
    }
}

function updateMediaPreview(data) {
    const container = document.getElementById('preview-media-container');
    const filenameEl = document.getElementById('bound-media-filename');
    const statusEl = document.getElementById('bound-media-status');

    if (!container) return;

    let mediaFile = "";
    if (data.selected_pending_media) {
        mediaFile = data.selected_pending_media;
    } else if (data.latest_video) {
        mediaFile = data.latest_video;
    } else if (data.latest_image) {
        mediaFile = data.latest_image;
    }

    if (!mediaFile) {
        container.innerHTML = '<div class="no-media-msg">No media bound yet</div>';
        filenameEl.textContent = 'none';
        statusEl.textContent = 'idle';
        statusEl.className = 'detail-val';
        return;
    }

    const filename = mediaFile.split('/').pop() || mediaFile.split('\\').pop();
    filenameEl.textContent = filename;
    
    if (data.selected_pending_media) {
        statusEl.textContent = 'BOUND (READY)';
        statusEl.className = 'detail-val success-color text-glow';
    } else {
        statusEl.textContent = 'UNBOUND (AGENT DRAFT)';
        statusEl.className = 'detail-val error-color text-glow';
    }

    const ext = filename.split('.').pop().toLowerCase();
    const isVideo = ['mp4', 'mov', 'webm', 'mkv'].includes(ext);

    container.innerHTML = '';
    const viewUrl = `${API_BASE}/media/view?file_name=${encodeURIComponent(filename)}`;

    if (isVideo) {
        const video = document.createElement('video');
        video.src = viewUrl;
        video.controls = true;
        video.autoplay = true;
        video.loop = true;
        video.muted = true;
        container.appendChild(video);
    } else {
        const img = document.createElement('img');
        img.src = viewUrl;
        container.appendChild(img);
    }
}

async function refreshDashboard() {
    try {
        const [statsRes, logsRes, postsRes, agentRes] = await Promise.all([
            fetch(`${API_BASE}/dashboard/stats`),
            fetch(`${API_BASE}/dashboard/logs`),
            fetch(`${API_BASE}/posts/recent`),
            fetch(`${API_BASE}/agents/status`)
        ]);

        if (!statsRes.ok || !logsRes.ok || !postsRes.ok || !agentRes.ok) {
            throw new Error('API response was not OK');
        }

        const stats = await statsRes.json();
        const logs = await logsRes.json();
        const posts = await postsRes.json();
        const agent = await agentRes.json();

        updateInsights(stats);
        updateAgentCards(agent);
        updateMediaPreview(agent);
        replaceLogs(logs.logs || []);
        updateRecentPosts(posts.posts || []);
        setSystemStatus('SYSTEM ONLINE', 'active');
    } catch (err) {
        setSystemStatus('API OFFLINE', 'error-color');
        replaceLogs([
            '[SYSTEM] Could not connect to backend API server.',
            `[ERROR] ${String(err)}`
        ]);
    }
}

async function publishNow() {
    const button = document.getElementById('publish-now-btn');
    if (button) {
        button.disabled = true;
        button.textContent = 'PUBLISHING...';
    }

    addUiLog('Manual publish triggered');
    try {
        const response = await fetch(`${API_BASE}/publish`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        });
        const data = await response.json();

        if (!response.ok || !data.ok) {
            throw new Error(data.error || 'Publish failed');
        }

        addUiLog(`Publish success: ${data.result.post_id}`);
    } catch (err) {
        addUiLog(`Publish failed: ${String(err)}`);
    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = 'PUBLISH NEXT POST';
        }
        refreshDashboard();
    }
}

// Initial fire
init3D();
refreshDashboard();
setInterval(refreshDashboard, 5000);

const publishBtn = document.getElementById('publish-now-btn');
if (publishBtn) {
    publishBtn.addEventListener('click', publishNow);
}
