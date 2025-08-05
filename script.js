document.addEventListener('DOMContentLoaded', () => {
    // ===================================
    // === BAGIAN 1: SELEKSI ELEMEN DOM ===
    // ===================================
    // Seleksi semua elemen dari HTML agar mudah diakses
    const body = document.body;
    const wheelContainer = document.querySelector('.wheel-container');
    const canvas = document.getElementById('spin-wheel');
    const ctx = canvas.getContext('2d');
    const spinBtn = document.getElementById('spin-btn');
    const groupsContainer = document.getElementById('groups-container');
    const resultActions = document.getElementById('result-actions');
    const footerText = document.getElementById('footer-text');
    const allButtons = document.querySelectorAll('button');
    const confirmationModal = document.getElementById('confirmation-modal');
    const modalParticipantName = document.getElementById('modal-participant-name');
    const confirmAddBtn = document.getElementById('confirm-add-btn');
    const confirmKeepBtn = document.getElementById('confirm-keep-btn');
    const modeAutoBtn = document.getElementById('mode-auto-btn');
    const modeManualBtn = document.getElementById('mode-manual-btn');
    const autoInputSection = document.getElementById('auto-input-section');
    const manualInputSection = document.getElementById('manual-input-section');
    const participantCountInput = document.getElementById('participant-count');
    const groupCountInput = document.getElementById('group-count');
    const manualParticipantsInput = document.getElementById('manual-participants');
    const manualGroupCountInput = document.getElementById('manual-group-count');
    const setupBtn = document.getElementById('setup-btn');
    const instantShuffleBtn = document.getElementById('instant-shuffle-btn');
    const resetBtn = document.getElementById('reset-btn');
    const toastContainer = document.getElementById('toast-container');

    // ===================================
    // === BAGIAN 2: STATE APLIKASI ===
    // ===================================
    // Variabel untuk menyimpan data dan status aplikasi
    let participants = [], remainingParticipants = [], groups = [];
    let groupCount = 0, isSpinning = false, currentRotation = 0;
    let selectedParticipantCache = null, scrollPosition = 0;
    const colors = ["#8E44AD", "#3498DB", "#16A085", "#E67E22", "#E74C3C", "#F1C40F", "#2ECC71", "#D35400", "#9B59B6", "#34495E"];

    // ===================================
    // === BAGIAN 3: AUDIO MANAGER ===
    // ===================================
    // Objek untuk mengelola semua efek suara
    const audioManager = {
        audioCtx: null,
        tickInterval: null,
        tickSoundIndex: 0,
        tickPresets: [ // Koleksi suara 'tick' yang bervariasi
            { type: 'square', frequency: 1200, volume: 0.05 },
            { type: 'triangle', frequency: 1000, volume: 0.06 },
            { type: 'sawtooth', frequency: 1400, volume: 0.04 },
            { type: 'sine', frequency: 1500, volume: 0.05 },
        ],
        // Inisialisasi Audio Context
        init() { try { this.audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { console.warn('Web Audio API is not supported.'); } },
        // Fungsi dasar untuk memainkan suara
        _playSound(t, f, d, v = 0.2, o = {}) { if (!this.audioCtx) return; const s = this.audioCtx.createOscillator(), n = this.audioCtx.createGain(); s.connect(n), n.connect(this.audioCtx.destination), s.type = t, n.gain.setValueAtTime(v, this.audioCtx.currentTime), o.rampTo ? (s.frequency.setValueAtTime(f, this.audioCtx.currentTime), s.frequency.exponentialRampToValueAtTime(o.rampTo, this.audioCtx.currentTime + .8 * d)) : s.frequency.setValueAtTime(f, this.audioCtx.currentTime), n.gain.exponentialRampToValueAtTime(.001, this.audioCtx.currentTime + d), s.start(this.audioCtx.currentTime), s.stop(this.audioCtx.currentTime + d) },
        // Suara spesifik untuk setiap aksi
        playClick() { this._playSound('triangle', 600, 0.1, 0.1) },
        playSuccess() { this._playSound('sine', 880, .4, .25, { rampTo: 1046.5 }) },
        playReset() { this._playSound('sawtooth', 300, .2, .15, { rampTo: 150 }) },
        // Memulai suara 'tick' bervariasi
        startTicking() {
            if (this.tickInterval) clearInterval(this.tickInterval);
            const currentSound = this.tickPresets[this.tickSoundIndex];
            this.tickInterval = setInterval(() => { this._playSound(currentSound.type, currentSound.frequency, .05, currentSound.volume) }, 120);
            this.tickSoundIndex = (this.tickSoundIndex + 1) % this.tickPresets.length; // Pindah ke suara berikutnya
        },
        // Menghentikan suara 'tick'
        stopTicking() { clearInterval(this.tickInterval) }
    };
    
    // ===================================
    // === BAGIAN 4: FUNGSI-FUNGSI UTAMA ===
    // ===================================
    
    // Fungsi inisialisasi utama yang dijalankan saat halaman dimuat
    const init = () => {
        audioManager.init();
        setupEventListeners();
        updateFooter();
        drawWheel();
    };

    // Mendaftarkan semua event listener pada elemen interaktif
    const setupEventListeners = () => {
        allButtons.forEach(btn => btn.addEventListener('click', () => audioManager.playClick()));
        modeAutoBtn.addEventListener('click', () => switchInputMode('auto'));
        modeManualBtn.addEventListener('click', () => switchInputMode('manual'));
        setupBtn.addEventListener('click', setupGenerator);
        instantShuffleBtn.addEventListener('click', instantShuffle);
        resetBtn.addEventListener('click', resetAll);
        spinBtn.addEventListener('click', startSpin);
        document.getElementById('copy-btn').addEventListener('click', copyResults);
        document.getElementById('whatsapp-btn').addEventListener('click', shareToWhatsApp);
        confirmAddBtn.addEventListener('click', handleConfirmAdd);
        confirmKeepBtn.addEventListener('click', handleConfirmKeep);
        confirmationModal.addEventListener('click', (e) => { if (e.target === confirmationModal) handleConfirmKeep(); });
    };
    
    // --- FUNGSI UNTUK NOTIFIKASI & MODAL ---
    
    // Menampilkan notifikasi toast yang modern
    const showToast = (message) => {
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.textContent = message;
        toastContainer.appendChild(toast);
        setTimeout(() => {
            toast.classList.add('removing');
            toast.addEventListener('animationend', () => toast.remove());
        }, 4000); // Hilang setelah 4 detik
    };
    
    // Memberi highlight merah pada input yang salah
    const highlightError = (element) => {
        element.classList.add('input-error');
        setTimeout(() => element.classList.remove('input-error'), 2500);
    };
    
    // Menampilkan modal dan mengunci scroll body (solusi anti-geser)
    const showModal = () => {
        scrollPosition = window.pageYOffset;
        body.style.top = `-${scrollPosition}px`;
        body.classList.add('modal-active');
        confirmationModal.classList.remove('hidden');
    };

    // Menyembunyikan modal dan mengembalikan scroll body
    const hideModal = () => {
        body.classList.remove('modal-active');
        body.style.top = '';
        window.scrollTo(0, scrollPosition);
        confirmationModal.classList.add('hidden');
    };

    // --- FUNGSI LOGIKA APLIKASI ---

    // Mengganti mode input antara otomatis dan manual
    const switchInputMode = (mode) => {
        if (mode === 'auto') { modeAutoBtn.classList.add('active'); modeManualBtn.classList.remove('active'); autoInputSection.classList.remove('hidden'); manualInputSection.classList.add('hidden'); } else { modeAutoBtn.classList.remove('active'); modeManualBtn.classList.add('active'); autoInputSection.classList.add('hidden'); manualInputSection.classList.remove('hidden'); }
    };
    
    // Membaca dan memvalidasi input pengguna, menggunakan Toast untuk error
    const readInputs = () => {
        const isAutoMode = modeAutoBtn.classList.contains('active');
        participants = []; groupCount = 0;
        if (isAutoMode) {
            const pCount = parseInt(participantCountInput.value);
            const gCount = parseInt(groupCountInput.value);
            if (!pCount || pCount < 2) { showToast("Jumlah peserta minimal harus 2."); highlightError(participantCountInput); return false; }
            if (!gCount || gCount < 2) { showToast("Jumlah kelompok minimal harus 2."); highlightError(groupCountInput); return false; }
            participants = Array.from({ length: pCount }, (_, i) => String(i + 1));
            groupCount = gCount;
        } else {
            const manualList = manualParticipantsInput.value.trim().split('\n').filter(p => p.trim() !== '');
            const gCount = parseInt(manualGroupCountInput.value);
             if (manualList.length < 2) { showToast("Masukkan minimal 2 peserta."); highlightError(manualParticipantsInput); return false; }
            if (!gCount || gCount < 2) { showToast("Jumlah kelompok minimal harus 2."); highlightError(manualGroupCountInput); return false; }
            participants = manualList;
            groupCount = gCount;
        }
        if (participants.length < groupCount) { showToast("Jumlah peserta tidak boleh lebih sedikit dari kelompok."); highlightError(participantCountInput); highlightError(manualParticipantsInput); return false; }
        return true;
    };

    // Menyiapkan roda dan grup berdasarkan input
    const setupGenerator = () => {
        if (!readInputs()) return;
        resetState(false);
        remainingParticipants = [...participants]; groups = Array.from({ length: groupCount }, () => []);
        spinBtn.disabled = false; groupsContainer.innerHTML = '<p class="placeholder">Roda siap. Klik PUTAR untuk memulai.</p>'; resultActions.classList.add('hidden');
        drawWheel();
    };

    // Mengacak semua peserta secara instan tanpa roda
    const instantShuffle = () => {
        if (!readInputs()) return;
        resetState(false);
        let shuffled = [...participants].sort(() => 0.5 - Math.random());
        groups = Array.from({ length: groupCount }, () => []);
        shuffled.forEach((participant, index) => groups[index % groupCount].push(participant));
        remainingParticipants = []; displayGroups(); drawWheel();
        spinBtn.disabled = true; resultActions.classList.remove('hidden');
    };
    
    // Menggambar roda putar pada elemen canvas
    const drawWheel = () => {
        const numSegments = remainingParticipants.length; const arcSize = (2 * Math.PI) / (numSegments || 1); const wheelRadius = canvas.width / 2;
        ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.save(); ctx.translate(wheelRadius, wheelRadius);
        if (numSegments === 0) {
            ctx.beginPath(); ctx.arc(0, 0, wheelRadius - 10, 0, 2 * Math.PI); ctx.fillStyle = '#444'; ctx.fill();
            ctx.fillStyle = 'white'; ctx.font = `bold ${wheelRadius * .1}px Poppins`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText("SELESAI", 0, 0);
        } else {
            for (let i = 0; i < numSegments; i++) {
                ctx.beginPath(); ctx.fillStyle = colors[i % colors.length]; ctx.moveTo(0, 0); ctx.arc(0, 0, wheelRadius - 10, i * arcSize, (i + 1) * arcSize, false); ctx.closePath(); ctx.fill();
                ctx.save(); ctx.fillStyle = 'white'; ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 4;
                const text = remainingParticipants[i]; const fontSize = Math.max(11, Math.min(18, wheelRadius / numSegments * 2.5)); ctx.font = `600 ${fontSize}px Poppins`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const angle = i * arcSize + arcSize / 2;
                ctx.rotate(angle); ctx.fillText(text, wheelRadius * .6, 0); ctx.restore();
            }
        }
        ctx.restore();
    };

    // Memulai animasi putaran roda
    const startSpin = () => {
        if (isSpinning || remainingParticipants.length === 0) return;
        isSpinning = true; spinBtn.disabled = true; wheelContainer.classList.add('is-spinning'); audioManager.startTicking();
        const spinDegrees = Math.random() * 360 + 5000; currentRotation += spinDegrees; canvas.style.transform = `rotate(${currentRotation}deg)`;
        canvas.addEventListener('transitionend', handleSpinEnd, { once: true });
    };

    // Dijalankan setelah animasi putaran selesai
    const handleSpinEnd = () => {
        audioManager.stopTicking(); audioManager.playSuccess(); wheelContainer.classList.remove('is-spinning');
        const finalAngle = currentRotation % 360; const segmentAngle = 360 / remainingParticipants.length;
        const winnerIndex = Math.floor(((360 - finalAngle + 270) % 360) / segmentAngle);
        selectedParticipantCache = remainingParticipants[winnerIndex];
        modalParticipantName.textContent = selectedParticipantCache;
        showModal();
    };

    // Menangani konfirmasi untuk memasukkan peserta ke grup
    const handleConfirmAdd = () => {
        const winner = selectedParticipantCache; const winnerIndex = remainingParticipants.indexOf(winner);
        if (winnerIndex > -1) { remainingParticipants.splice(winnerIndex, 1); }
        const targetGroup = groups.reduce((prev, curr) => curr.length < prev.length ? curr : prev); targetGroup.push(winner);
        displayGroups(); drawWheel();
        isSpinning = false;
        if (remainingParticipants.length > 0) { spinBtn.disabled = false; } else { spinBtn.disabled = true; resultActions.classList.remove('hidden'); }
        hideModal();
    };

    // Menangani pilihan untuk tidak memasukkan peserta dan memutar ulang
    const handleConfirmKeep = () => {
        isSpinning = false; if (remainingParticipants.length > 0) { spinBtn.disabled = false; }
        hideModal();
    };

    // Menampilkan kartu-kartu grup pada UI
    const displayGroups = () => {
        groupsContainer.innerHTML = '';
        groups.forEach((group, index) => {
            if (group.length === 0) return;
            const groupCard = document.createElement('div'); groupCard.className = 'group-card'; groupCard.style.animationDelay = `${index * .1}s`;
            const title = document.createElement('h3'); title.textContent = `Kelompok ${index + 1}`;
            const list = document.createElement('ul');
            group.forEach((member, memberIndex) => { const item = document.createElement('li'); item.textContent = member; item.style.animationDelay = `${memberIndex * .05 + .2}s`; list.appendChild(item); });
            groupCard.appendChild(title); groupCard.appendChild(list); groupsContainer.appendChild(groupCard);
        });
    };

    // Mereset seluruh aplikasi ke keadaan awal
    const resetAll = () => {
        audioManager.playReset(); resetState(true);
        participantCountInput.value = ''; groupCountInput.value = ''; manualParticipantsInput.value = ''; manualGroupCountInput.value = '';
        spinBtn.disabled = true; resultActions.classList.add('hidden');
        hideModal();
        groupsContainer.innerHTML = '<p class="placeholder">Atur peserta & kelompok, lalu siapkan roda atau acak langsung.</p>';
        currentRotation = 0; canvas.style.transition = 'none'; canvas.style.transform = 'rotate(0deg)';
        setTimeout(() => { canvas.style.transition = 'transform 8s cubic-bezier(0.2, 1, 0.3, 1)'; drawWheel(); }, 50);
    };

    // Fungsi helper untuk mereset variabel state
    const resetState = (fullReset) => {
        isSpinning = false; selectedParticipantCache = null;
        if (fullReset) { participants = []; remainingParticipants = []; groups = []; groupCount = 0; }
    };

    // Menyalin hasil ke clipboard dengan feedback modern
    const copyResults = () => {
        const copyBtn = document.getElementById('copy-btn');
        let resultText = "Hasil Pembagian Kelompok:\n\n";
        groups.forEach((group, index) => {
            resultText += `Kelompok ${index + 1}: ${group.join(', ')}\n`;
        });
        navigator.clipboard.writeText(resultText).then(() => {
            const originalText = copyBtn.textContent;
            copyBtn.textContent = '✔ Berhasil Disalin!';
            copyBtn.style.backgroundColor = 'var(--success-color)';
            copyBtn.disabled = true;
            setTimeout(() => {
                copyBtn.textContent = originalText;
                copyBtn.style.backgroundColor = '';
                copyBtn.disabled = false;
            }, 2500);
        }).catch(err => {
            console.error('Gagal menyalin hasil: ', err);
            showToast('Gagal menyalin ke clipboard.');
        });
    };
    
    // Membagikan hasil ke WhatsApp
    const shareToWhatsApp = () => {
        let r = "Hasil Pembagian Kelompok:\n\n";
        groups.forEach((g, i) => { r += `*Kelompok ${i + 1}*: ${g.join(', ')}\n` }), window.open(`https://wa.me/?text=${encodeURIComponent(r)}`, '_blank')
    };
    
    // Memperbarui tahun di footer secara otomatis
    const updateFooter = () => {
        footerText.textContent = `© Masadi ${new Date().getFullYear()}`;
    };

    // Menjalankan fungsi inisialisasi
    init();
});
