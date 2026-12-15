// Ashro Living - Client Application Controller

let state = {
    properties: [],
    rooms: [],
    activeFilter: 'all',
    selectedLocation: '',
    currentRoom: null
};

document.addEventListener('DOMContentLoaded', async () => {
    // Default dates
    const today = new Date();
    const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    const dateStr = nextMonth.toISOString().split('T')[0];

    const searchDateInput = document.getElementById('searchMoveInDate');
    if (searchDateInput) searchDateInput.value = dateStr;

    const reserveDateInput = document.getElementById('reserveMoveInDate');
    if (reserveDateInput) reserveDateInput.value = dateStr;

    const visitDateInput = document.getElementById('visitDate');
    if (visitDateInput) {
        const nextWeek = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
        visitDateInput.value = nextWeek.toISOString().split('T')[0];
    }

    updateNavbarAuthState();
    await loadInitialData();

    // Trigger search on Enter key in search inputs
    ['searchLocation', 'searchRoomType', 'searchMoveInDate'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    applySearchFilters();
                }
            });
        }
    });
});

function updateNavbarAuthState() {
    const user = AuthService.getCurrentUser();
    const label = document.getElementById('navAuthLabel');
    if (!label) return;

    if (user) {
        if (user.role === 'admin') {
            label.textContent = `Manager: ${user.name.split(' ')[0]}`;
        } else {
            label.textContent = `Resident: ${user.name.split(' ')[0]}`;
        }
    } else {
        label.textContent = 'Sign In';
    }
}

async function loadInitialData() {
    try {
        const [props, rooms] = await Promise.all([
            AshroAPI.get('/properties'),
            AshroAPI.get('/rooms')
        ]);
        state.properties = props;
        state.rooms = rooms;

        populateLocationDropdowns();
        renderRooms(state.rooms);
    } catch (err) {
        console.error('Failed to load initial data:', err);
        showToast('Error connecting to Ashro Living service', 'error');
    }
}

function populateLocationDropdowns() {
    const searchLocation = document.getElementById('searchLocation');
    const visitPropertySelect = document.getElementById('visitPropertySelect');

    const activeProps = state.properties.filter(p => p.status === 'Active');

    if (searchLocation) {
        searchLocation.innerHTML = '<option value="">All Operating Campuses (Vastral, Naroda, Rabari Colony)</option>';
        activeProps.forEach(p => {
            searchLocation.innerHTML += `<option value="${p.id}">${p.name} — ${p.area}</option>`;
        });
    }

    if (visitPropertySelect) {
        visitPropertySelect.innerHTML = '';
        activeProps.forEach(p => {
            visitPropertySelect.innerHTML += `<option value="${p.id}">${p.name} — ${p.area}</option>`;
        });
        updateVisitRoomsDropdown();
    }
}

function updateVisitRoomsDropdown() {
    const visitPropertySelect = document.getElementById('visitPropertySelect');
    const visitRoomSelect = document.getElementById('visitRoomSelect');
    if (!visitPropertySelect || !visitRoomSelect) return;

    const selectedPropId = visitPropertySelect.value;
    const matchingRooms = state.rooms.filter(r => !selectedPropId || r.property_id == selectedPropId);

    const prevVal = visitRoomSelect.value;
    visitRoomSelect.innerHTML = '<option value="">Any Available Suite</option>';
    matchingRooms.forEach(r => {
        visitRoomSelect.innerHTML += `<option value="${r.id}">${r.name} (${r.room_type} — ${formatINR(r.price_monthly)}/mo)</option>`;
    });

    if (prevVal && matchingRooms.some(r => r.id == prevVal)) {
        visitRoomSelect.value = prevVal;
    } else {
        visitRoomSelect.value = "";
    }
}

function renderRooms(rooms) {
    const container = document.getElementById('roomsContainer');
    const counterText = document.getElementById('residenceCounterText');
    if (!container) return;

    if (counterText) {
        counterText.textContent = `Displaying ${rooms.length} curated residence${rooms.length === 1 ? '' : 's'} in Amdavad`;
    }

    if (!rooms || rooms.length === 0) {
        container.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px; background: #FFFFFF; border-radius: 12px; border: 1px solid var(--border-light);">
                <h3 style="font-size: 24px; color: var(--text-heading); margin-bottom: 8px;">No matching residences found</h3>
                <p style="color: var(--text-muted); font-size: 14px; margin-bottom: 24px;">Please adjust your filter parameters or location selection.</p>
                <button class="btn-secondary" onclick="resetFilters()">View All Residences</button>
            </div>
        `;
        return;
    }

    container.innerHTML = rooms.map((room, idx) => {
        const fastImg = (room.cover_image || '')
            .replace(/w=\d+/g, 'w=640')
            .replace(/q=\d+/g, 'q=75') + (String(room.cover_image).includes('unsplash.com') && !String(room.cover_image).includes('fm=webp') ? '&fm=webp' : '');
        return `
            <div class="marian-room-card marian-reveal" style="transition-delay: ${Math.min(idx * 80, 320)}ms;" data-id="${room.id}" onclick="openRoomDetails(${room.id})">
                <div class="marian-room-img-wrap">
                    <img src="${fastImg}" alt="${room.name}" class="marian-room-img img-fade" loading="lazy" decoding="async" onload="this.classList.add('loaded')">
                </div>
                <div class="marian-room-body">
                    <h3>${room.name}</h3>
                    <div class="marian-room-meta">
                        <span><strong>${formatINR(room.price_monthly)}</strong> / month</span>
                        <span>${room.property_area}</span>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    initRoomCardsMotion();
}

// Filter Actions
function setRoomTypeFilter(type, buttonEl) {
    state.activeFilter = type;
    document.querySelectorAll('.category-pill').forEach(btn => btn.classList.remove('active'));
    if (buttonEl) buttonEl.classList.add('active');
    applyCombinedFilters();
}

function applySearchFilters() {
    const locSelect = document.getElementById('searchLocation');
    const typeSelect = document.getElementById('searchRoomType');

    state.selectedLocation = locSelect ? locSelect.value : '';
    const roomType = typeSelect ? typeSelect.value : 'all';

    const pills = document.querySelectorAll('.category-pill');
    pills.forEach(pill => {
        if (pill.textContent.includes(roomType) || (roomType === 'all' && pill.textContent.includes('All'))) {
            pill.classList.add('active');
        } else {
            pill.classList.remove('active');
        }
    });

    state.activeFilter = roomType;
    applyCombinedFilters();

    const targetSection = document.getElementById('rooms') || document.getElementById('roomsContainer');
    if (targetSection) {
        const headerOffset = 80;
        const elementPosition = targetSection.getBoundingClientRect().top;
        const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
        window.scrollTo({
            top: offsetPosition,
            behavior: 'smooth'
        });
    }
}

function applyCombinedFilters() {
    let filtered = [...state.rooms];

    if (state.selectedLocation) {
        filtered = filtered.filter(r => r.property_id == state.selectedLocation);
    }

    if (state.activeFilter && state.activeFilter !== 'all') {
        filtered = filtered.filter(r => r.room_type.toLowerCase() === state.activeFilter.toLowerCase());
    }

    renderRooms(filtered);
}

function resetFilters() {
    state.activeFilter = 'all';
    state.selectedLocation = '';
    const locSelect = document.getElementById('searchLocation');
    if (locSelect) locSelect.value = '';
    const typeSelect = document.getElementById('searchRoomType');
    if (typeSelect) typeSelect.value = 'all';

    document.querySelectorAll('.category-pill').forEach((pill, idx) => {
        if (idx === 0) pill.classList.add('active');
        else pill.classList.remove('active');
    });

    renderRooms(state.rooms);
}

// Room Details Modal
async function openRoomDetails(roomId) {
    try {
        const room = await AshroAPI.get(`/rooms/${roomId}`);
        state.currentRoom = room;

        const content = document.getElementById('roomDetailsContent');
        if (!content) return;

        const gallery = room.gallery && room.gallery.length ? room.gallery : [room.cover_image];
        const features = room.features || [];

        content.innerHTML = `
            <div style="margin-bottom: 20px;">
                <span class="location-status-tag active" style="margin-bottom: 8px;">${room.tag || room.room_type}</span>
                <h2 style="font-size: 30px; margin-bottom: 4px;">${room.name}</h2>
                <p style="color: var(--text-muted); font-size: 13px;">Ashro Living &bull; ${room.property_name} (${room.property_area}, Amdavad)</p>
            </div>

            <div style="position: relative; margin-bottom: 24px;">
                <img id="modalMainImg" src="${gallery[0]}" alt="${room.name}" style="width: 100%; height: 320px; object-fit: cover; border-radius: 8px; border: 1px solid var(--border-light);">
                <div style="display: flex; gap: 10px; margin-top: 10px; overflow-x: auto;">
                    ${gallery.map((img, idx) => `
                        <img src="${img}" style="width: 80px; height: 60px; object-fit: cover; border-radius: 4px; cursor: pointer; border: 2px solid ${idx === 0 ? 'var(--text-heading)' : 'transparent'};"
                             onclick="changeModalGalleryImg('${img}', this)">
                    `).join('')}
                </div>
            </div>

            <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; text-align: center;">
                <div style="background: var(--bg-primary); padding: 12px; border-radius: 6px; border: 1px solid var(--border-subtle);">
                    <strong style="font-size: 14px; display: block; color: var(--text-heading);">${room.size_sqft} sq.ft</strong>
                    <span style="font-size: 11px; color: var(--text-muted);">Floor Area</span>
                </div>
                <div style="background: var(--bg-primary); padding: 12px; border-radius: 6px; border: 1px solid var(--border-subtle);">
                    <strong style="font-size: 14px; display: block; color: var(--text-heading);">${room.washroom_type}</strong>
                    <span style="font-size: 11px; color: var(--text-muted);">Sanitary</span>
                </div>
                <div style="background: var(--bg-primary); padding: 12px; border-radius: 6px; border: 1px solid var(--border-subtle);">
                    <strong style="font-size: 14px; display: block; color: var(--text-heading);">${room.air_conditioned ? 'Climate Control' : 'Standard'}</strong>
                    <span style="font-size: 11px; color: var(--text-muted);">AC Spec</span>
                </div>
                <div style="background: var(--bg-primary); padding: 12px; border-radius: 6px; border: 1px solid var(--border-subtle);">
                    <strong style="font-size: 14px; display: block; color: var(--text-heading);">${room.balcony ? 'Private Balcony' : 'Large Window'}</strong>
                    <span style="font-size: 11px; color: var(--text-muted);">Aspect</span>
                </div>
            </div>

            <div style="margin-bottom: 20px;">
                <h4 style="font-size: 18px; margin-bottom: 8px;">Architecture & Comfort Overview</h4>
                <p style="font-size: 14px; color: var(--text-muted); line-height: 1.7;">${room.description}</p>
            </div>

            <div style="margin-bottom: 24px;">
                <h4 style="font-size: 18px; margin-bottom: 10px;">Included Hospitality Appointments</h4>
                <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                    ${features.map(f => `<span class="spec-badge">${f}</span>`).join('')}
                </div>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--border-light); padding-top: 20px; flex-wrap: wrap; gap: 16px;">
                <div>
                    <span style="font-size: 11px; color: var(--text-muted); text-transform: uppercase; font-weight: 700; letter-spacing: 0.5px;">All-Inclusive Monthly Tariff</span>
                    <div style="font-family: var(--font-serif); font-size: 28px; font-weight: 600; color: var(--text-heading);">
                        ${formatINR(room.price_monthly)}<span style="font-family: var(--font-sans); font-size: 13px; color: var(--text-muted);"> / month</span>
                    </div>
                    <span style="font-size: 11px; color: var(--accent-cocoa);">Includes 3 Wholesome Meals, Fiber Internet & Daily Housekeeping</span>
                </div>
                <div style="display: flex; gap: 10px;">
                    <button class="btn-secondary" onclick="closeModal('roomDetailsModal'); openVisitModal(${room.property_id}, ${room.id})">Schedule Tour</button>
                    <button class="btn-primary" onclick="closeModal('roomDetailsModal'); openReserveModal(${room.id})">Reserve Suite &rarr;</button>
                </div>
            </div>
        `;

        document.getElementById('roomDetailsModal').classList.add('active');
    } catch (err) {
        showToast('Unable to load residence details', 'error');
    }
}

function changeModalGalleryImg(src, thumbEl) {
    const mainImg = document.getElementById('modalMainImg');
    if (mainImg) mainImg.src = src;

    if (thumbEl && thumbEl.parentElement) {
        Array.from(thumbEl.parentElement.children).forEach(el => el.style.borderColor = 'transparent');
        thumbEl.style.borderColor = 'var(--text-heading)';
    }
}

// Authentication Modal Logic
function openAuthModal() {
    const user = AuthService.getCurrentUser();
    if (user) {
        // Already logged in, route to their respective portal
        if (user.role === 'admin') {
            window.location.href = '/admin';
        } else {
            window.location.href = '/resident';
        }
        return;
    }

    toggleAuthMode('signin');
    document.getElementById('authModal').classList.add('active');
}

function toggleAuthMode(targetMode) {
    const modeInput = document.getElementById('authMode');
    const currentMode = modeInput ? modeInput.value : 'signin';
    const nextMode = targetMode || (currentMode === 'signin' ? 'signup' : 'signin');

    if (modeInput) modeInput.value = nextMode;

    const nameGroup = document.getElementById('authNameGroup');
    const phoneGroup = document.getElementById('authPhoneGroup');
    const titleEl = document.getElementById('authModalTitle');
    const subtitleEl = document.getElementById('authModalSubtitle');
    const submitBtn = document.getElementById('authSubmitBtn');
    const switchPrompt = document.getElementById('authSwitchPrompt');
    const switchBtn = document.getElementById('authSwitchBtn');
    const errBox = document.getElementById('authErrorMessage');
    if (errBox) errBox.style.display = 'none';

    const nameInput = document.getElementById('authName');
    const phoneInput = document.getElementById('authPhone');

    if (nextMode === 'signup') {
        if (nameGroup) nameGroup.style.display = 'flex';
        if (phoneGroup) phoneGroup.style.display = 'flex';
        if (nameInput) nameInput.required = true;
        if (phoneInput) phoneInput.required = true;
        if (titleEl) titleEl.textContent = 'Create an Account';
        if (subtitleEl) subtitleEl.textContent = 'Register as a new resident to view rooms and bookings.';
        if (submitBtn) submitBtn.innerHTML = 'Create Account &rarr;';
        if (switchPrompt) switchPrompt.textContent = 'Already have an account?';
        if (switchBtn) switchBtn.innerHTML = 'Sign In &rarr;';
    } else {
        if (nameGroup) nameGroup.style.display = 'none';
        if (phoneGroup) phoneGroup.style.display = 'none';
        if (nameInput) {
            nameInput.required = false;
            nameInput.value = '';
        }
        if (phoneInput) {
            phoneInput.required = false;
            phoneInput.value = '';
        }
        if (titleEl) titleEl.textContent = 'Sign In';
        if (subtitleEl) subtitleEl.textContent = 'Enter your email & password to access your dashboard.';
        if (submitBtn) submitBtn.innerHTML = 'Sign In &rarr;';
        if (switchPrompt) switchPrompt.textContent = "Don't have an account yet?";
        if (switchBtn) switchBtn.innerHTML = 'Sign Up &rarr;';
    }
}

async function handleAuthSubmit(e) {
    e.preventDefault();
    const mode = (document.getElementById('authMode') || {}).value || 'signin';
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;
    const errBox = document.getElementById('authErrorMessage');

    try {
        if (errBox) errBox.style.display = 'none';

        let user;
        if (mode === 'signup') {
            const name = document.getElementById('authName').value.trim();
            const phone = document.getElementById('authPhone').value.trim();
            user = await AuthService.signup(name, email, password, phone);
            closeModal('authModal');
            showToast(`Account created! Welcome, ${user.name}`, 'success');
            window.location.href = '/resident';
        } else {
            user = await AuthService.login(email, password);
            closeModal('authModal');
            showToast(`Welcome back, ${user.name}`, 'success');

            if (user.role === 'admin') {
                window.location.href = '/admin';
            } else {
                window.location.href = '/resident';
            }
        }
    } catch (err) {
        if (errBox) {
            errBox.textContent = err.message || 'Operation failed. Please verify your details.';
            errBox.style.display = 'block';
        } else {
            showToast(err.message || 'Error occurred', 'error');
        }
    }
}

// Visit Booking Modal
function openVisitModal(propertyIdOrIdentifier = null, roomId = null) {
    const modal = document.getElementById('visitModal');
    if (!modal) return;

    let targetPropId = null;

    if (propertyIdOrIdentifier !== null && propertyIdOrIdentifier !== undefined) {
        // If directly a property ID
        const byId = state.properties.find(p => p.id == propertyIdOrIdentifier);
        if (byId) {
            targetPropId = byId.id;
        } else if (typeof propertyIdOrIdentifier === 'string') {
            const lower = propertyIdOrIdentifier.toLowerCase();
            const bySlugOrName = state.properties.find(p =>
                (p.slug && p.slug.toLowerCase().includes(lower)) ||
                (p.name && p.name.toLowerCase().includes(lower)) ||
                (p.area && p.area.toLowerCase().includes(lower))
            );
            if (bySlugOrName) {
                targetPropId = bySlugOrName.id;
            }
        }
    }

    if (roomId) {
        const room = state.rooms.find(r => r.id == roomId);
        if (room) {
            targetPropId = room.property_id;
        }
    }

    const propSelect = document.getElementById('visitPropertySelect');
    if (propSelect) {
        if (targetPropId) {
            propSelect.value = targetPropId;
        } else if (!propSelect.value && state.properties.length > 0) {
            propSelect.value = state.properties[0].id;
        }
        updateVisitRoomsDropdown();
    }

    const roomSelect = document.getElementById('visitRoomSelect');
    if (roomSelect) {
        if (roomId) {
            roomSelect.value = roomId;
        } else {
            // Default room sharing preference to Any Available Suite
            roomSelect.value = "";
        }
    }

    // Default visit date to tomorrow if blank
    const dateInput = document.getElementById('visitDate');
    if (dateInput && !dateInput.value) {
        const d = new Date();
        d.setDate(d.getDate() + 1);
        dateInput.value = d.toISOString().split('T')[0];
    }

    modal.classList.add('active');
}

async function handleVisitSubmit(e) {
    e.preventDefault();
    const tourTypeEl = document.querySelector('input[name="tourType"]:checked');
    const propSelect = document.getElementById('visitPropertySelect');
    const payload = {
        name: document.getElementById('visitName').value,
        email: document.getElementById('visitEmail').value,
        phone: document.getElementById('visitPhone').value,
        property_id: propSelect ? propSelect.value : null,
        room_id: document.getElementById('visitRoomSelect').value || null,
        visit_date: document.getElementById('visitDate').value,
        visit_time: document.getElementById('visitTime').value,
        tour_type: tourTypeEl ? tourTypeEl.value : 'In-Person',
        notes: document.getElementById('visitNotes').value
    };

    try {
        await AshroAPI.post('/visits', payload);
        closeModal('visitModal');
        showToast('Visit confirmed! Manager Piyush has been notified via Email & SMS.', 'success');
        e.target.reset();
    } catch (err) {
        showToast(err.message || 'Failed to submit tour request', 'error');
    }
}

// Instant Reserve Modal
function openReserveModal(roomId) {
    const room = state.rooms.find(r => r.id == roomId);
    if (!room) return;
    state.currentRoom = room;

    const modal = document.getElementById('reserveModal');
    document.getElementById('reserveRoomId').value = room.id;

    const summaryCard = document.getElementById('reserveSummaryCard');
    if (summaryCard) {
        summaryCard.innerHTML = `
            <div style="display: flex; gap: 14px; align-items: center;">
                <img src="${room.cover_image}" alt="${room.name}" style="width: 70px; height: 70px; object-fit: cover; border-radius: 6px;">
                <div>
                    <h4 style="font-size: 18px; margin-bottom: 2px;">${room.name}</h4>
                    <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 2px;">Ashro Living &bull; ${room.property_name} (${room.property_area})</p>
                    <span style="font-size: 11px; font-weight: 700; color: var(--accent-cocoa); text-transform: uppercase;">${room.room_type}</span>
                </div>
            </div>
        `;
    }

    // Pre-fill guest details if signed in
    const loggedUser = AuthService.getCurrentUser();
    if (loggedUser) {
        const gn = document.getElementById('reserveGuestName');
        const ge = document.getElementById('reserveGuestEmail');
        const gp = document.getElementById('reserveGuestPhone');
        if (gn && !gn.value) gn.value = loggedUser.name || '';
        if (ge && !ge.value) ge.value = loggedUser.email || '';
        if (gp && !gp.value) gp.value = loggedUser.phone || '';
    }

    const upiPhoneEl = document.getElementById('reserveUpiPhone');
    if (upiPhoneEl) {
        const isNaroda = (room.property_area || '').toLowerCase().includes('naroda');
        upiPhoneEl.textContent = isNaroda ? '089800 09473 (Naroda Branch)' : '089800 09475 (Rabari Colony / Vastral)';
    }

    updateReservePricing();
    toggleReservePaymentMode();
    modal.classList.add('active');
}

function toggleReservePaymentMode() {
    const modeEl = document.getElementById('reservePaymentMode');
    const upiBox = document.getElementById('upiPaymentBox');
    const utrInput = document.getElementById('reserveUtrInput');
    const btn = document.getElementById('reserveSubmitBtn');
    if (!modeEl) return;

    const isUpi = modeEl.value === 'upi';
    if (upiBox) upiBox.style.display = isUpi ? 'block' : 'none';
    if (utrInput) utrInput.required = isUpi;
    if (btn) {
        btn.innerHTML = isUpi
            ? 'Submit UPI Reference &amp; Confirm Room &rarr;'
            : 'Confirm Room Reservation &rarr;';
    }
}

function updateReservePricing() {
    const room = state.currentRoom;
    if (!room) return;

    const tenureSelect = document.getElementById('reserveTenure');
    const tenure = tenureSelect ? parseInt(tenureSelect.value) : 6;

    let monthlyRent = room.price_monthly;
    let discount = 0;

    if (tenure >= 6) {
        discount = 1000;
        monthlyRent = monthlyRent - discount;
    } else if (tenure >= 3) {
        discount = 500;
        monthlyRent = monthlyRent - discount;
    }

    const tokenFee = 2000;
    const deposit = monthlyRent;

    const breakdown = document.getElementById('reservePriceBreakdown');
    if (breakdown) {
        breakdown.innerHTML = `
            <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 6px;">
                <span>Monthly Tariff (All-inclusive Meals & Fiber):</span>
                <strong>${formatINR(monthlyRent)}/mo ${discount > 0 ? `<s style="color: #999; font-weight: 400; font-size: 11px;">${formatINR(room.price_monthly)}</s>` : ''}</strong>
            </div>
            ${discount > 0 ? `
                <div style="display: flex; justify-content: space-between; font-size: 12px; color: var(--accent-cocoa); margin-bottom: 6px;">
                    <span>Privilege Long-Stay Rebate:</span>
                    <span>- ${formatINR(discount)}/mo</span>
                </div>
            ` : ''}
            <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 6px;">
                <span>Refundable Escrow Security Deposit:</span>
                <strong>${formatINR(deposit)}</strong>
            </div>
            <div style="border-top: 1px solid var(--border-light); margin: 8px 0; padding-top: 8px; display: flex; justify-content: space-between; font-size: 14px;">
                <span style="font-weight: 700; color: var(--text-heading);">Immediate Token Deposit to Secure Suite:</span>
                <strong style="color: var(--text-heading); font-size: 16px;">${formatINR(tokenFee)}</strong>
            </div>
        `;
    }
}

async function handleReserveSubmit(e) {
    e.preventDefault();
    const tenureSelect = document.getElementById('reserveTenure');
    const tenure = tenureSelect ? parseInt(tenureSelect.value) : 6;
    const room = state.currentRoom;

    let monthlyRent = room.price_monthly;
    let discount = 0;
    if (tenure >= 6) {
        discount = 1000;
        monthlyRent -= discount;
    } else if (tenure >= 3) {
        discount = 500;
        monthlyRent -= discount;
    }

    const paymentMode = document.getElementById('reservePaymentMode')?.value || 'pay_at_pg';
    const utrVal = (document.getElementById('reserveUtrInput')?.value || '').trim();
    const isUpi = paymentMode === 'upi';

    if (isUpi && utrVal.length < 6) {
        showToast('Please enter a valid UPI Transaction / UTR ID', 'error');
        return;
    }

    const user = AuthService.getCurrentUser();
    const payload = {
        user_id: user ? user.id : null,
        room_id: parseInt(document.getElementById('reserveRoomId').value),
        guest_name: document.getElementById('reserveGuestName').value,
        guest_email: document.getElementById('reserveGuestEmail').value,
        guest_phone: document.getElementById('reserveGuestPhone').value,
        move_in_date: document.getElementById('reserveMoveInDate').value,
        tenure_months: tenure,
        monthly_rent: monthlyRent,
        security_deposit: monthlyRent,
        discount_applied: discount,
        token_amount_paid: isUpi ? 2000.0 : 0.0,
        payment_method: isUpi ? `UPI (UTR: ${utrVal})` : 'Pay at PG',
        special_requests: isUpi ? `UPI UTR Reference: ${utrVal}` : 'Token payment scheduled at PG check-in',
        meal_plan_included: true
    };

    try {
        const res = await AshroAPI.post('/bookings', payload);
        closeModal('reserveModal');
        showToast(`Reservation Confirmed. Reference: ${res.data.booking_reference}`, 'success');
        e.target.reset();

        const updatedRooms = await AshroAPI.get('/rooms');
        state.rooms = updatedRooms;
        applyCombinedFilters();
    } catch (err) {
        showToast(err.message || 'Error completing reservation', 'error');
    }
}

// Priority Waitlist Modal / Trigger
function openWaitlistModal(campusName) {
    const campusSelect = document.getElementById('inqCampus');
    if (campusSelect) {
        for (let i = 0; i < campusSelect.options.length; i++) {
            if (campusSelect.options[i].text.includes(campusName)) {
                campusSelect.selectedIndex = i;
                break;
            }
        }
    }
    const msg = document.getElementById('inqMessage');
    if (msg) msg.value = `I am interested in joining the priority pre-booking waitlist for ${campusName}.`;

    const contactSection = document.getElementById('contact');
    if (contactSection) {
        contactSection.scrollIntoView({ behavior: 'smooth' });
    }
}

// Inquiry Form Submission
async function handleInquirySubmit(e) {
    e.preventDefault();
    const payload = {
        name: document.getElementById('inqName').value,
        email: document.getElementById('inqEmail').value,
        phone: document.getElementById('inqPhone').value,
        subject: document.getElementById('inqCampus').value,
        message: document.getElementById('inqMessage').value
    };

    try {
        await AshroAPI.post('/inquiries', payload);
        showToast('Your inquiry has been received. Our concierge will be in touch shortly.', 'success');
        e.target.reset();
    } catch (err) {
        showToast(err.message || 'Failed to submit inquiry', 'error');
    }
}

// FAQ Toggle
function toggleFaq(btnEl) {
    const box = btnEl.closest('.faq-box');
    box.classList.toggle('open');
}

function closeModal(modalId) {
    const m = document.getElementById(modalId);
    if (m) m.classList.remove('active');
}

// Interactive Google Map Explorer for Bhagwati PG Group 01, 02, 03
const mapBranchData = {
    group01: {
        title: "Bhagwati PG Group 01 — Rabari Colony",
        address: "Rabari Vas, Metro Station, 113, Rabari Colony, Ahmedabad, Gujarat 380026 • Tel: 089800 09475",
        embedUrl: "https://maps.google.com/maps?q=Bhagwati+PG+Group+01+Rabari+Colony+Ahmedabad&t=&z=16&ie=UTF8&iwloc=&output=embed",
        mapLink: "https://www.google.com/maps/search/?api=1&query=Bhagwati+PG+Group+01+Rabari+Colony+Ahmedabad"
    },
    group02: {
        title: "Bhagwati PG Group 02 — Vastral",
        address: "Metro Station, B-21, New Gajendra Society, near Vastral, Ahmedabad, Gujarat 382418 • Tel: 089800 09475",
        embedUrl: "https://maps.google.com/maps?q=Bhagwati+PG+Group+02+Vastral+Ahmedabad&t=&z=16&ie=UTF8&iwloc=&output=embed",
        mapLink: "https://www.google.com/maps/search/?api=1&query=Bhagwati+PG+Group+02+Vastral+Ahmedabad"
    },
    group03: {
        title: "Bhagwati PG Group 03 — Naroda",
        address: "Near Jain Derasar, Surdhara Society, Naroda, Ahmedabad, Gujarat 382330 • Tel: 089800 09473",
        embedUrl: "https://maps.google.com/maps?q=Bhagwati+PG+Group+03+Naroda+Ahmedabad&t=&z=16&ie=UTF8&iwloc=&output=embed",
        mapLink: "https://www.google.com/maps/search/?api=1&query=Bhagwati+PG+Group+03+Naroda+Ahmedabad"
    }
};

function openExploreMapModal(defaultGroup = 'group01') {
    switchMapBranch(defaultGroup);
    const modal = document.getElementById('exploreMapModal');
    if (modal) modal.classList.add('active');
}

function switchMapBranch(groupKey) {
    const data = mapBranchData[groupKey] || mapBranchData.group01;
    
    // Update active tab button
    ['group01', 'group02', 'group03'].forEach(k => {
        const tabId = k === 'group01' ? 'mapTab01' : (k === 'group02' ? 'mapTab02' : 'mapTab03');
        const tab = document.getElementById(tabId);
        if (tab) {
            if (k === groupKey) tab.classList.add('active');
            else tab.classList.remove('active');
        }
    });

    const iframe = document.getElementById('exploreMapIframe');
    const titleEl = document.getElementById('exploreBranchTitle');
    const addrEl = document.getElementById('exploreBranchAddress');
    const linkEl = document.getElementById('exploreBranchMapLink');

    if (iframe) iframe.src = data.embedUrl;
    if (titleEl) titleEl.textContent = data.title;
    if (addrEl) addrEl.textContent = data.address;
    if (linkEl) linkEl.href = data.mapLink;
}

// Marian Hero Slider
const heroSlidesContent = [
    { title: "TOP PG IN AHMEDABAD", sub: "Bhagwati PG Group" },
    { title: "VASTRAL • NARODA • METRO", sub: "Furnished AC Rooms & Homemade Food" },
    { title: "COMFORT FROM DAY ONE", sub: "Zero Brokerage & 24/7 Security" }
];
let currentHeroSlide = 0;

function goToHeroSlide(index) {
    const slides = document.querySelectorAll('.marian-hero-slide');
    const dots = document.querySelectorAll('.marian-hero-dots span');
    const titleEl = document.getElementById('heroSlideTitle');
    const subEl = document.getElementById('heroSlideSub');
    if (!slides.length) return;

    currentHeroSlide = (index + slides.length) % slides.length;
    slides.forEach((s, i) => s.classList.toggle('active', i === currentHeroSlide));
    dots.forEach((d, i) => d.classList.toggle('active', i === currentHeroSlide));

    if (titleEl && subEl && heroSlidesContent[currentHeroSlide]) {
        titleEl.style.animation = 'none';
        subEl.style.animation = 'none';
        void titleEl.offsetWidth;
        titleEl.textContent = heroSlidesContent[currentHeroSlide].title;
        subEl.textContent = heroSlidesContent[currentHeroSlide].sub;
        titleEl.style.animation = 'fadeInUp 0.8s ease both';
        subEl.style.animation = 'fadeInDown 0.8s ease 0.15s both';
    }
}

setInterval(() => {
    if (document.querySelectorAll('.marian-hero-slide').length) {
        goToHeroSlide(currentHeroSlide + 1);
    }
}, 5500);

// Marian Testimonial Carousel
const testimonialsData = [
    {
        avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=160&q=75&fm=webp",
        quote: "\"Clean rooms, good home food, and very supportive management. Living near the metro station made my daily office commute effortless.\"",
        author: "<strong>Aarav Sharma</strong>, Resident at Vastral"
    },
    {
        avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=160&q=75&fm=webp",
        quote: "\"Very safe environment for students. Rooms are cleaned every day, Wi-Fi is fast, and there was zero brokerage when I moved in.\"",
        author: "<strong>Kavya Patel</strong>, Student at Naroda"
    },
    {
        avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=160&q=75&fm=webp",
        quote: "\"Two minutes walk from Rabari Colony Metro. Best value PG in East Ahmedabad with proper Gujarati and North Indian meals.\"",
        author: "<strong>Hardik Shah</strong>, Resident at Rabari Colony"
    }
];
let currentTestiIdx = 0;

function changeTestimonial(delta) {
    const slide = document.getElementById('testiSlideContent');
    if (!slide) return;
    slide.style.opacity = '0';
    setTimeout(() => {
        currentTestiIdx = (currentTestiIdx + delta + testimonialsData.length) % testimonialsData.length;
        const item = testimonialsData[currentTestiIdx];
        const av = document.getElementById('testiAvatar');
        const qt = document.getElementById('testiQuote');
        const au = document.getElementById('testiAuthor');
        if (av) av.src = item.avatar;
        if (qt) qt.textContent = item.quote;
        if (au) au.innerHTML = item.author;
        slide.style.opacity = '1';
    }, 200);
}

// Plan 2: 3D Tilt & Staggered Reveal for Dynamic Room Cards
function initRoomCardsMotion() {
    const cards = document.querySelectorAll('.marian-room-card');
    if (!cards.length) return;

    // Ensure cached images fade in immediately
    cards.forEach(card => {
        const img = card.querySelector('.img-fade');
        if (img && img.complete) img.classList.add('loaded');
    });

    // Observe room cards for staggered entrance
    if ('IntersectionObserver' in window) {
        const roomObs = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    roomObs.unobserve(entry.target);
                }
            });
        }, { threshold: 0.1 });
        cards.forEach(c => roomObs.observe(c));
    } else {
        cards.forEach(c => c.classList.add('is-visible'));
    }

    // Subtle pointer 3D tilt on desktop hover
    const supportsHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!supportsHover || prefersReduced) return;

    cards.forEach(card => {
        card.addEventListener('mousemove', (e) => {
            const rect = card.getBoundingClientRect();
            const x = (e.clientX - rect.left) / rect.width - 0.5;
            const y = (e.clientY - rect.top) / rect.height - 0.5;
            const rotX = (-y * 5).toFixed(2);
            const rotY = (x * 5).toFixed(2);
            card.style.transform = `perspective(900px) rotateX(${rotX}deg) rotateY(${rotY}deg) translateY(-4px)`;
        });
        card.addEventListener('mouseleave', () => {
            card.style.transform = '';
        });
    });
}

// Plan 2: Preloader, Sticky Header, Scroll Reveal, Counters & Deferred Maps
document.addEventListener('DOMContentLoaded', () => {
    // 1. Preloader Curtain Fade
    const preloader = document.getElementById('preloader-active');
    if (preloader) {
        const hidePreloader = () => preloader.classList.add('done');
        window.addEventListener('load', () => setTimeout(hidePreloader, 180));
        setTimeout(hidePreloader, 750);
    }

    // 2. Staggered Scroll Reveal for Static Sections & Branch Cards
    const branchCards = document.querySelectorAll('.marian-branch-card');
    branchCards.forEach((c, idx) => {
        c.style.transitionDelay = `${idx * 100}ms`;
    });

    const revealEls = document.querySelectorAll('.marian-reveal, .marian-feature-row, .marian-branch-card');
    if ('IntersectionObserver' in window) {
        const obs = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    obs.unobserve(entry.target);
                }
            });
        }, { threshold: 0.12 });
        revealEls.forEach(el => {
            el.classList.add('marian-reveal');
            obs.observe(el);
        });
    } else {
        revealEls.forEach(el => el.classList.add('is-visible'));
    }

    // 3. Animated Number Counter
    const counters = document.querySelectorAll('.marian-count[data-target]');
    if (counters.length && 'IntersectionObserver' in window) {
        const countObs = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                const el = entry.target;
                const target = parseInt(el.getAttribute('data-target'), 10) || 3;
                let current = 0;
                const step = () => {
                    current += 1;
                    el.textContent = current;
                    if (current < target) {
                        setTimeout(step, 140);
                    }
                };
                el.textContent = '0';
                setTimeout(step, 150);
                countObs.unobserve(el);
            });
        }, { threshold: 0.5 });
        counters.forEach(c => countObs.observe(c));
    }

    // 4. Deferred Lazy-Load for Embedded Google Maps
    const deferredMaps = document.querySelectorAll('iframe.deferred-map-iframe[data-src]');
    if (deferredMaps.length) {
        if ('IntersectionObserver' in window) {
            const mapObs = new IntersectionObserver((entries) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        const iframe = entry.target;
                        if (!iframe.src && iframe.dataset.src) {
                            iframe.src = iframe.dataset.src;
                        }
                        mapObs.unobserve(iframe);
                    }
                });
            }, { rootMargin: '400px 0px' });
            deferredMaps.forEach(m => mapObs.observe(m));
        } else {
            deferredMaps.forEach(m => { if (!m.src && m.dataset.src) m.src = m.dataset.src; });
        }
    }

    // 5. Sticky Header Shrink & Scroll-to-Top Button
    const header = document.querySelector('header');
    const scrollBtn = document.getElementById('scrollUpBtn');
    window.addEventListener('scroll', () => {
        const y = window.scrollY;
        if (header) header.classList.toggle('scrolled', y > 60);
        if (scrollBtn) scrollBtn.classList.toggle('show', y > 400);
    }, { passive: true });
});
