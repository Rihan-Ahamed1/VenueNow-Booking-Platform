/** The API base URL, consistent with server.js */
const API = 'http://localhost:8000';

/* ---------- ✅ Initialization ---------- */
document.addEventListener('DOMContentLoaded', () => {
    
    /* ---------- DOM Elements (Core App) ---------- */
    const mainContent = document.getElementById('main-content');
    const hallDetailsPage = document.getElementById('hall-details-page');
    const paymentPage = document.getElementById('payment-page');
    const addBookingSection = document.getElementById('add-booking-section');
    const yourBookingsSection = document.getElementById('your-bookings-section');

    const searchDateInput = document.getElementById('searchDate');
    const searchButton = document.getElementById('searchButton');
    const hallSelect = document.getElementById('hallSelect');
    const bookingDateInput = document.getElementById('bookingDate');
    const addBookingButton = document.getElementById('addBookingButton');
    const refreshButton = document.getElementById('refreshButton');
    const cancelAllButton = document.getElementById('cancelAllButton');
    const resultsDiv = document.getElementById('results');
    const hallListDiv = document.getElementById('hall-list');
    const bookingsTableBody = document.querySelector('#bookings-table tbody');
    const hallDetailContent = document.getElementById('hall-detail-content');

    /* ---------- DOM Elements (Payment Page) ---------- */
    const paymentMethodsSection = document.getElementById('payment-methods-section');
    const qrCodeSection = document.getElementById('qr-code-section');
    
    const payUpiButton = document.getElementById('pay-upi-button');
    const payCardButton = document.getElementById('pay-card-button');
    const payCashButton = document.getElementById('pay-cash-button');
    const confirmPaymentButton = document.getElementById('confirm-payment-button');
    
    const payHallName = document.getElementById('pay-hall-name');
    const payDate = document.getElementById('pay-date');
    const payAmount = document.getElementById('pay-amount');

    let currentBookingId = null; 
    
    /* ---------- Add Core Event Listeners ---------- */
    searchButton.addEventListener('click', searchHalls);
    addBookingButton.addEventListener('click', addBooking);
    refreshButton.addEventListener('click', loadBookings);
    cancelAllButton.addEventListener('click', cancelAllBookings);
    
    // Clicking any payment option shows the QR Code scanner
    payUpiButton.addEventListener('click', showQRCode);
    payCardButton.addEventListener('click', showQRCode);
    payCashButton.addEventListener('click', showQRCode);
    
    // Clicking the "I have paid" button actually confirms the payment
    confirmPaymentButton.addEventListener('click', handlePayment);

    /* ---------- Utils ---------- */
    function todayISO() { return new Date().toISOString().split('T')[0]; }
    function maxAdvanceISO(years = 1) {
      const d = new Date();
      d.setFullYear(d.getFullYear() + years);
      return d.toISOString().split('T')[0];
    }
    function isValidBookingDate(dateStr) {
      const today = todayISO();
      const max = maxAdvanceISO(1);
      if (!dateStr) return { valid: false, message: 'Please select a date.' };
      if (dateStr < today) return { valid: false, message: 'Cannot book a past date!' };
      if (dateStr > max) return { valid: false, message: `Cannot book more than 1 year in advance (max: ${max})` };
      return { valid: true };
    }

    function showMessage(containerId, message, type = 'info') {
      const container = document.getElementById(containerId);
      if (!container) return; 
      container.className = `message-container message-${type}`;
      container.textContent = message;
      setTimeout(() => {
          container.innerHTML = '';
          container.className = 'message-container';
      }, 5000);
    }

    function toggleLoading(button, isLoading) {
        if (!button) return; 
        const buttons = [confirmPaymentButton, payUpiButton, payCardButton, payCashButton, addBookingButton, searchButton, refreshButton, cancelAllButton];
        if ([confirmPaymentButton, payUpiButton, payCardButton, payCashButton].includes(button)) {
            buttons.forEach(btn => { if (btn) btn.disabled = isLoading; });
        } else {
            button.disabled = isLoading;
        }
        if (isLoading) {
            button.classList.add('loading');
            button.textContent = 'Processing...';
        } else {
            buttons.forEach(btn => { if (btn) btn.classList.remove('loading'); });
            if(button.id === 'refreshButton') button.textContent = 'Refresh List';
            if(button.id === 'searchButton') button.textContent = 'Search Availability';
            if(button.id === 'addBookingButton') button.textContent = 'Add Booking';
            if(button.id === 'cancelAllButton') button.textContent = 'Cancel All Bookings';
            if(button.id === 'confirm-payment-button') button.textContent = 'I Have Paid ✅';
        }
    }

    async function apiFetch(endpoint, options = {}) {
        const headers = new Headers({
            'Content-Type': 'application/json',
            ...options.headers,
        });
        
        const newOptions = { ...options, headers };

        try {
            const response = await fetch(`${API}${endpoint}`, newOptions);
            const contentType = response.headers.get("content-type");

            if (!response.ok) {
                if (contentType && contentType.includes("application/json")) {
                    const errorData = await response.json();
                    throw new Error(errorData.error || 'API call failed');
                }
                throw new Error(`Server error: ${response.status} ${response.statusText}. Please restart your Node server.`);
            }
            if (response.status === 204 || !contentType || !contentType.includes("application/json")) {
                 return { ok: true }; 
            }
            const data = await response.json();
            return data;
        } catch (e) {
            console.error('API Error:', e);
            throw e;
        }
    }

    function formatPrice(amount) {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0
        }).format(amount ?? 15000);
    }

    /* ---------- Navigation Functions ---------- */
    function showMainPage() {
        mainContent.style.display = 'block';
        hallDetailsPage.style.display = 'none';
        paymentPage.style.display = 'none';
        hallDetailContent.innerHTML = '';
    }
    window.showMainPage = showMainPage;

    /* ---------- Load halls + list (Public) ---------- */
    async function loadHallOptions() {
      try {
        const halls = await apiFetch('/api/halls');
        
        hallSelect.innerHTML = '';
        const defaultOpt = document.createElement('option');
        defaultOpt.value = "";
        defaultOpt.textContent = "-- Select a Venue --";
        hallSelect.appendChild(defaultOpt);

        halls.forEach(h => {
          const opt = document.createElement('option');
          opt.value = h.id;
          opt.textContent = h.name;
          hallSelect.appendChild(opt);
        });

        displayHallDetails(halls);

        const min = todayISO();
        const max = maxAdvanceISO(1);
        searchDateInput.min = min;
        searchDateInput.max = max;
        bookingDateInput.min = min;
        bookingDateInput.max = max;
        document.getElementById('searchHelp').textContent = `(Search window: ${min} to ${max})`;
      } catch (e) {
        showMessage('hall-list', 'Unable to load halls. Did you run seed.js?', 'error');
      }
    }

    function displayHallDetails(halls) {
        hallListDiv.innerHTML = '';
        if (!Array.isArray(halls) || halls.length === 0) {
            hallListDiv.innerHTML = `<div class="empty">No halls configured in the database yet. Run seed.js!</div>`;
            return;
        }
        halls.forEach(h => {
            const div = document.createElement('div');
            div.className = 'hall-card';
            div.onclick = () => viewHallDetails(h.id); 
            
            // ✅ FIXED: Added images/ folder to path
            const imagePath = `images/hall${h.id}_1.jpg`; 

            // ✅ FIXED: Added images/ folder and onerror=null to stop infinite loop blinking!
            div.innerHTML = `
                <img src="${imagePath}" alt="${h.name}" class="hall-card-image" onerror="this.onerror=null; this.src='images/bgpic123.jpg'">
                <div class="hall-card-content">
                    <h3>${h.name}</h3>
                    <p><span class="muted">Location:</span> ${h.location ?? '-'}</p>
                    <p style="font-weight: 600; color: var(--primary-600);">${formatPrice(15000)} / day</p>
                </div>
            `;
            hallListDiv.appendChild(div);
        });
    }

    /* ---------- View Hall Details Page ---------- */
    async function viewHallDetails(hallId) {
        mainContent.style.display = 'none';
        paymentPage.style.display = 'none'; 
        hallDetailsPage.style.display = 'block';

        try {
            const halls = await apiFetch('/api/halls');
            const hall = halls.find(h => h.id === Number(hallId));
            if (!hall) {
                hallDetailContent.innerHTML = `<p class="empty">Hall not found.</p>`;
                return;
            }
            
            // ✅ FIXED: Added images/ folder to all gallery paths
            const images = [
                `images/hall${hallId}_1.jpg`,
                `images/hall${hallId}_2.jpg`,
                `images/hall${hallId}_3.jpg`,
                `images/hall${hallId}_4.jpg`,
                `images/hall${hallId}_5.jpg` 
            ];
            
            hallDetailContent.innerHTML = `
                <h2 style="text-align:center; color: var(--primary-700);">${hall.name}</h2>
                <p style="text-align:center; color: var(--muted);">The ${hall.name} is a premier venue for your special events.</p>
                
                <div style="background: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0; border: 1px solid var(--border);">
                    <h3 style="margin-top:0;">Venue Details</h3>
                    <ul style="list-style: none; padding: 0; margin: 0; display: grid; gap: 10px;">
                        <li><strong>📍 Location:</strong> ${hall.location ?? '-'}</li>
                        <li><strong>👥 Capacity:</strong> ${hall.capacity ?? '-'} guests</li>
                        <li><strong>💰 Price:</strong> ${formatPrice(15000)} / day</li>
                    </ul>
                </div>

                <h3 style="text-align:center;">Image Gallery</h3>
                <div class="gallery">
                    ${images.map(img => `<img src="${img}" alt="Image of ${hall.name} interior" onerror="this.style.display='none'">`).join('')}
                </div>
                <div style="text-align: center; margin-top: 30px;">
                    <button class="btn btn-primary" style="padding: 12px 30px; font-size: 1.1em;" onclick="bookHall(${hall.id})">Book This Hall Now</button>
                </div>
            `;

        } catch (e) {
            hallDetailContent.innerHTML = `<p class="empty">Error loading hall details.</p>`;
        }
    }

    /* ---------- Simple Booking from a Hall Card ---------- */
    async function bookHall(hallId) {
        const date = prompt("Enter booking date (YYYY-MM-DD):");
        if (!date) return;
        const validation = isValidBookingDate(date);
        if (!validation.valid) {
            alert(validation.message);
            return;
        }
        try {
            const data = await apiFetch('/api/availability', {
                method: 'POST',
                body: JSON.stringify({ hallId, date })
            });
            if (data.ok) {
                alert("Booking successful! Please check 'Your Bookings' to pay.");
                showMainPage();
                loadBookings();
            } else {
                alert(data.error || "Error adding booking");
            }
        } catch (err) {
            alert("Network error: " + err);
        }
    }
    window.bookHall = bookHall;

    /* ---------- Search availability ---------- */
    async function searchHalls(event) {
        if (event) event.preventDefault();
        const dateIso = searchDateInput.value;
        const validation = isValidBookingDate(dateIso);
        if (!validation.valid) {
            showMessage('results', validation.message, 'error');
            return;
        }
        resultsDiv.innerHTML = `<p class="muted" style="text-align:center;">Searching database...</p>`;
        toggleLoading(searchButton, true);
        try {
            const data = await apiFetch(`/api/availability?date=${encodeURIComponent(dateIso)}`);
            const halls = data.halls || [];
            resultsDiv.innerHTML = '';
            if (halls.length === 0) {
                resultsDiv.innerHTML = `<div class="message-container message-error">❌ No halls available for ${dateIso}.</div>`;
            } else {
                const list = document.createElement('div');
                list.className = 'notice';
                list.innerHTML = `<h3 style="margin-top:0; color:var(--success);">✅ ${halls.length} Available Halls on ${dateIso}:</h3>`;
                halls.forEach(h => {
                    const p = document.createElement('p');
                    p.style.margin = "4px 0";
                    p.textContent = `• ${h.name} (${h.location})`;
                    list.appendChild(p);
                });
                resultsDiv.appendChild(list);
            }
        } catch (e) {
            showMessage('results', 'Error searching availability.', 'error');
        } finally {
            toggleLoading(searchButton, false);
        }
    }

    /* ---------- Detailed Add Booking with Services ---------- */
    async function addBooking(event) {
        if (event) event.preventDefault();
        const hallId = hallSelect.value;
        const bookingDate = bookingDateInput.value;
        if (!hallId) {
            showMessage('booking-message', 'Please select a hall from the dropdown.', 'error');
            return;
        }
        const validation = isValidBookingDate(bookingDate);
        if (!validation.valid) {
            showMessage('booking-message', validation.message, 'error');
            return;
        }
        const services = Array.from(document.querySelectorAll('.serviceCheckbox:checked')).map(cb => cb.value);
        toggleLoading(addBookingButton, true);
        try {
            const data = await apiFetch('/api/availability', {
                method: 'POST',
                body: JSON.stringify({ hallId, date: bookingDate, services })
            });
            if (data.ok) {
                showMessage('booking-message', `Booking added successfully! Check the table below.`, 'success');
                bookingDateInput.value = '';
                document.querySelectorAll('.serviceCheckbox').forEach(cb => (cb.checked = false));
                await loadBookings();
            }
        } catch (e) {
            showMessage('booking-message', e.message || 'Error adding booking.', 'error');
        } finally {
            toggleLoading(addBookingButton, false);
        }
    }

    /* ---------- Load all bookings ---------- */
    async function loadBookings() {
        bookingsTableBody.innerHTML = `<tr><td colspan="5" class="empty">Loading your bookings...</td></tr>`; 
        toggleLoading(refreshButton, true);
        try {
            const bookings = await apiFetch('/bookings');
            bookingsTableBody.innerHTML = '';
            if (!bookings || bookings.length === 0) {
                bookingsTableBody.innerHTML = '<tr><td colspan="5" class="empty">No active bookings yet.</td></tr>'; 
                return;
            }
            bookings.forEach(b => {
                const services = b.services && Array.isArray(b.services) && b.services.length > 0 ? b.services.join(', ') : 'None';
                const tr = document.createElement('tr');
                const priceFormatted = formatPrice(b.price);
                const paymentStatusCell = b.paymentStatus === 'Paid'
                    ? `<span style="color: var(--success); font-weight: 600;">Paid ✅</span>`
                    : `<button class="btn btn-sm btn-primary" onclick="proceedToPay(
                            '${b.id}',
                            '${b.hallName ?? 'Unknown Hall'}',
                            '${b.bookingDate}',
                             ${b.price ?? 15000}
                         )">Pay Now</button>`;
                
                tr.innerHTML = `
                    <td data-label="Hall Name" style="font-weight: 500;">${b.hallName ?? '-'}</td>
                    <td data-label="Date">${b.bookingDate ?? '-'}</td>
                    <td data-label="Services" class="muted">${services}</td>
                    <td data-label="Price" style="font-weight: 600;">${priceFormatted}</td>
                    <td data-label="Payment Status & Actions">
                        <div style="display: flex; gap: 10px; align-items: center;">
                            ${paymentStatusCell}
                            <button class="btn btn-sm btn-danger" onclick="cancelBookingById('${b.id}')">Cancel</button>
                        </div>
                    </td>
                `;
                bookingsTableBody.appendChild(tr);
            });
        } catch (e) {
            bookingsTableBody.innerHTML = '<tr><td colspan="5" class="empty message-error">Error loading bookings. Check server.</td></tr>'; 
            showMessage('bookings-message', e.message || 'Error loading bookings.', 'error');
        } finally {
            toggleLoading(refreshButton, false);
        }
    }

    /* ---------- Handle Payment UI Switches ---------- */
    function proceedToPay(bookingId, hallName, date, price) {
        currentBookingId = bookingId; 
        mainContent.style.display = 'none';
        
        // Ensure the payment method buttons are visible and QR is hidden initially
        paymentMethodsSection.style.display = 'block';
        qrCodeSection.style.display = 'none';

        paymentPage.style.display = 'block';
        payHallName.textContent = hallName;
        payDate.textContent = date;
        payAmount.textContent = formatPrice(price);
    }
    window.proceedToPay = proceedToPay;

    function showQRCode() {
        // Hide the choice buttons, reveal the scanner image
        paymentMethodsSection.style.display = 'none';
        qrCodeSection.style.display = 'block';
    }

    /* ---------- Confirm Final Payment Action ---------- */
    async function handlePayment(event) {
        if (!currentBookingId) return;
        const clickedButton = event.target;
        toggleLoading(clickedButton, true);
        try {
            const data = await apiFetch(`/api/bookings/${currentBookingId}/pay`, { method: 'PUT' });
            if (data.ok) {
                showMessage('bookings-message', 'Payment successful! Your booking is confirmed.', 'success');
                showMainPage();
                await loadBookings();
            } else {
                showMessage('payment-message', data.error || 'Payment failed.', 'error');
            }
        } catch (e) {
            showMessage('payment-message', e.message || 'Payment simulation failed.', 'error');
        } finally {
            toggleLoading(clickedButton, false);
            currentBookingId = null;
        }
    }

    /* ---------- Cancel single booking by ID ---------- */
    async function cancelBookingById(id) {
        if (!confirm(`Are you sure you want to cancel this booking?`)) return;
        try {
            const data = await apiFetch(`/api/availability/${id}`, { method: 'DELETE' });
            if (data.ok) {
                showMessage('bookings-message', 'Booking successfully canceled.', 'success');
                await loadBookings();
            }
        } catch (e) {
            showMessage('bookings-message', e.message || 'Failed to cancel booking.', 'error');
        }
    }
    window.cancelBookingById = cancelBookingById;

    /* ---------- Cancel all bookings ---------- */
    async function cancelAllBookings() {
        if (!confirm('Are you sure you want to cancel ALL bookings? This cannot be undone.')) return;
        toggleLoading(cancelAllButton, true);
        try {
            const data = await apiFetch('/api/availability', { method: 'DELETE' });
            if (data.ok) {
                showMessage('bookings-message', 'All bookings have been successfully canceled.', 'success');
                await loadBookings();
            }
        } catch (e) {
            showMessage('bookings-message', e.message || 'Failed to cancel all bookings.', 'error');
        } finally {
            toggleLoading(cancelAllButton, false);
        }
    }

    /* ---------- Initial Page Load Logic ---------- */
    addBookingSection.style.display = 'block';
    yourBookingsSection.style.display = 'block';
    mainContent.style.display = 'block';
    hallDetailsPage.style.display = 'none';
    paymentPage.style.display = 'none';

    loadHallOptions();
    loadBookings();
});