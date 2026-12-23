import { auth, db } from './firebase-client.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    getDocs,
    onSnapshot,
    query,
    serverTimestamp,
    setDoc,
    where
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

const adminEmail = 'imuhammadali747@gmail.com';
const section = document.querySelector('#shorts');
const form = document.querySelector('#short-video-form');
const idInput = document.querySelector('#short-video-id');
const titleInput = document.querySelector('#short-video-title');
const descriptionInput = document.querySelector('#short-video-description');
const sourceInput = document.querySelector('#short-video-source');
const orderInput = document.querySelector('#short-video-order');
const status = document.querySelector('#short-admin-status');
const list = document.querySelector('#short-admin-list');
const commentsList = document.querySelector('#short-admin-comments');
const stats = document.querySelector('#short-admin-stats');
const cancelButton = document.querySelector('#short-video-cancel');

let videos = [];
let comments = [];
let videoStats = new Map();
let unsubscribeVideos;
let unsubscribeComments;

function setStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle('is-error', isError);
}

function resetForm() {
    form.reset();
    idInput.value = '';
    orderInput.value = String(videos.length + 1);
    cancelButton.hidden = true;
}

function renderStats() {
    stats.replaceChildren();
    if (!videos.length) {
        const empty = document.createElement('p');
        empty.className = 'empty-state';
        empty.textContent = 'Video statistikasini ko‘rish uchun video qo‘shing.';
        stats.appendChild(empty);
        return;
    }

    videos.forEach(function (video) {
        const videoComments = comments.filter(comment => comment.videoId === video.id);
        const item = videoStats.get(video.id) || { likes: 0 };
        const card = document.createElement('article');
        card.className = 'short-admin-stat-card';
        const title = document.createElement('strong');
        title.textContent = video.title;
        const values = document.createElement('div');
        values.innerHTML = `<span><i class="fa-solid fa-heart" aria-hidden="true"></i> ${item.likes} like</span><span><i class="fa-solid fa-comment" aria-hidden="true"></i> ${videoComments.length} komment</span>`;
        card.append(title, values);
        stats.appendChild(card);
    });
}

async function loadVideoStats() {
    await Promise.all(videos.map(async function (video) {
        try {
            const snapshot = await getDocs(collection(db, 'shortLikes', video.id, 'users'));
            videoStats.set(video.id, { likes: snapshot.size });
        } catch (error) {
            console.error('Video like statistikasi yuklanmadi:', error);
            videoStats.set(video.id, { likes: 0 });
        }
    }));
    renderStats();
    renderVideos();
}

function renderVideos() {
    list.replaceChildren();
    if (!videos.length) {
        const empty = document.createElement('p');
        empty.className = 'empty-state';
        empty.textContent = 'Hozircha video yo‘q.';
        list.appendChild(empty);
        return;
    }

    videos.forEach(function (video) {
        const card = document.createElement('article');
        card.className = 'short-admin-card';
        const content = document.createElement('div');
        const title = document.createElement('h4');
        title.textContent = video.title;
        const description = document.createElement('p');
        description.textContent = video.description || 'Tavsif yo‘q';
        const source = document.createElement('small');
        source.textContent = video.sourceUrl;
        const stat = videoStats.get(video.id) || { likes: 0 };
        const commentCount = comments.filter(comment => comment.videoId === video.id).length;
        const counters = document.createElement('span');
        counters.className = 'short-admin-counters';
        counters.innerHTML = `<i class="fa-solid fa-heart" aria-hidden="true"></i> ${stat.likes} <i class="fa-solid fa-comment" aria-hidden="true"></i> ${commentCount}`;
        content.append(title, description, source, counters);

        const actions = document.createElement('div');
        actions.className = 'short-admin-actions';
        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.innerHTML = '<i class="fa-solid fa-pen" aria-hidden="true"></i> Tahrirlash';
        editButton.addEventListener('click', function () {
            idInput.value = video.id;
            titleInput.value = video.title;
            descriptionInput.value = video.description;
            sourceInput.value = video.sourceUrl;
            orderInput.value = String(video.order || 0);
            cancelButton.hidden = false;
            form.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.className = 'is-danger';
        deleteButton.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i> O‘chirish';
        deleteButton.addEventListener('click', async function () {
            if (!window.confirm(`"${video.title}" videosini o‘chirmoqchimisiz?`)) return;
            deleteButton.disabled = true;
            try {
                const commentSnapshot = await getDocs(query(collection(db, 'shortComments'), where('videoId', '==', video.id)));
                const likeSnapshot = await getDocs(collection(db, 'shortLikes', video.id, 'users'));
                await Promise.all([
                    deleteDoc(doc(db, 'shortVideos', video.id)),
                    ...commentSnapshot.docs.map(item => deleteDoc(item.ref)),
                    ...likeSnapshot.docs.map(item => deleteDoc(item.ref))
                ]);
                setStatus('Video va unga tegishli ma’lumotlar o‘chirildi.');
            } catch (error) {
                console.error('Video o‘chirilmadi:', error);
                setStatus('Video o‘chirilmadi. Qayta urinib ko‘ring.', true);
            } finally {
                deleteButton.disabled = false;
            }
        });
        actions.append(editButton, deleteButton);
        card.append(content, actions);
        list.appendChild(card);
    });
}

function renderComments() {
    commentsList.replaceChildren();
    if (!comments.length) {
        const empty = document.createElement('p');
        empty.className = 'empty-state';
        empty.textContent = 'Hozircha kommentariyalar yo‘q.';
        commentsList.appendChild(empty);
        return;
    }

    comments.forEach(function (comment) {
        const card = document.createElement('article');
        card.className = 'short-admin-comment';
        const heading = document.createElement('h4');
        heading.textContent = comment.authorName || 'Foydalanuvchi';
        const text = document.createElement('p');
        text.textContent = comment.text || '';
        const video = videos.find(item => item.id === comment.videoId);
        const meta = document.createElement('small');
        meta.textContent = video?.title || comment.videoId;
        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i> O‘chirish';
        deleteButton.addEventListener('click', async function () {
            if (!window.confirm('Bu kommentariyani o‘chirmoqchimisiz?')) return;
            deleteButton.disabled = true;
            try {
                await deleteDoc(doc(db, 'shortComments', comment.id));
            } catch (error) {
                console.error('Kommentariya o‘chirilmadi:', error);
                setStatus('Kommentariya o‘chirilmadi.', true);
            } finally {
                deleteButton.disabled = false;
            }
        });
        card.append(heading, text, meta, deleteButton);
        commentsList.appendChild(card);
    });
}

form.addEventListener('submit', async function (event) {
    event.preventDefault();
    const sourceUrl = sourceInput.value.trim();
    if (!sourceUrl) {
        setStatus('Video manzilini kiriting.', true);
        return;
    }
    const saveButton = form.querySelector('button[type="submit"]');
    saveButton.disabled = true;
    try {
        const videoId = idInput.value || doc(collection(db, 'shortVideos')).id;
        await setDoc(doc(db, 'shortVideos', videoId), {
            title: titleInput.value.trim(),
            description: descriptionInput.value.trim(),
            sourceUrl,
            order: Number(orderInput.value) || 0,
            updatedAt: serverTimestamp()
        }, { merge: true });
        resetForm();
        setStatus('Video saqlandi.');
    } catch (error) {
        console.error('Video saqlanmadi:', error);
        setStatus('Video saqlanmadi. Qayta urinib ko‘ring.', true);
    } finally {
        saveButton.disabled = false;
    }
});

cancelButton.addEventListener('click', resetForm);

function startShortAdmin() {
    unsubscribeVideos?.();
    unsubscribeComments?.();
    unsubscribeVideos = onSnapshot(collection(db, 'shortVideos'), function (snapshot) {
        videos = snapshot.docs.map(function (item) {
            return { id: item.id, ...item.data() };
        }).sort(function (left, right) {
            return (Number(left.order) || 0) - (Number(right.order) || 0);
        });
        renderVideos();
        loadVideoStats();
    }, function (error) {
        console.error('Admin videolari yuklanmadi:', error);
        setStatus('Videolar yuklanmadi.', true);
    });

    unsubscribeComments = onSnapshot(collection(db, 'shortComments'), function (snapshot) {
        comments = snapshot.docs.map(function (item) {
            return { id: item.id, ...item.data() };
        }).sort(function (left, right) {
            const leftTime = left.createdAt?.toMillis?.() || 0;
            const rightTime = right.createdAt?.toMillis?.() || 0;
            return rightTime - leftTime;
        });
        renderComments();
        renderStats();
        renderVideos();
    }, function (error) {
        console.error('Admin kommentariyalari yuklanmadi:', error);
        setStatus('Kommentariyalar yuklanmadi.', true);
    });
}

onAuthStateChanged(auth, async function (user) {
    let canManageShorts = user?.email?.toLowerCase() === adminEmail;
    if (user && !canManageShorts) {
        try {
            const token = await user.getIdTokenResult();
            canManageShorts = Array.isArray(token.claims.adminSections) &&
                token.claims.adminSections.includes('shorts');
        } catch (error) {
            console.error('Shorts ruxsati tekshirilmadi:', error);
        }
    }
    if (auth.currentUser !== user) return;
    if (canManageShorts) {
        startShortAdmin();
    } else {
        unsubscribeVideos?.();
        unsubscribeComments?.();
        setStatus('Video boshqaruvi uchun admin hisobiga kiring.', true);
    }
});
