import { auth, db } from './firebase-client.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    onSnapshot,
    query,
    serverTimestamp,
    setDoc,
    where
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

const defaultVideos = [
    {
        id: 'construction-worker',
        title: 'Qurilish ishlaridan lavha',
        description: 'Yaxshi Niyat jamoasi ish jarayonidan qisqa lavha.',
        sourceUrl: '../kerakli dokument/construction-worker-wave.mp4',
        order: 1
    },
    {
        id: 'waterfront-drone',
        title: 'Qurilish loyihasi',
        description: 'Qurilish va ta’mirlash ishlaridan qisqa video.',
        sourceUrl: '../kerakli dokument/waterfront-drone-background.mp4',
        order: 2
    }
];

const section = document.querySelector('#shorts-section');
if (section) {
    const video = section.querySelector('#shorts-video');
    const title = section.querySelector('#shorts-title');
    const description = section.querySelector('#shorts-description');
    const count = section.querySelector('#shorts-video-count');
    const status = section.querySelector('#shorts-status');
    const playButton = section.querySelector('#shorts-play');
    const muteButton = section.querySelector('#shorts-mute');
    const previousButton = section.querySelector('#shorts-prev');
    const nextButton = section.querySelector('#shorts-next');
    const downButton = section.querySelector('#shorts-down');
    const autoNextButton = section.querySelector('#shorts-auto-next');
    const loopButton = section.querySelector('#shorts-loop');
    const likeButton = section.querySelector('#shorts-like');
    const likeCount = section.querySelector('#shorts-like-count');
    const commentsButton = section.querySelector('#shorts-comments');
    const commentCount = section.querySelector('#shorts-comment-count');
    const commentsPanel = section.querySelector('#shorts-comments-panel');
    const commentsClose = section.querySelector('#shorts-comments-close');
    const commentsList = section.querySelector('#shorts-comments-list');
    const commentForm = section.querySelector('#shorts-comment-form');
    const commentInput = section.querySelector('#shorts-comment-input');
    const commentSubmit = section.querySelector('#shorts-comment-submit');
    const progress = section.querySelector('#shorts-progress-bar');

    let videos = [];
    let currentIndex = 0;
    let currentUser = null;
    let liked = false;
    let unsubscribeLikes;
    let unsubscribeOwnLike;
    let unsubscribeComments;
    let autoNext = localStorage.getItem('shorts-auto-next') === 'on';
    let loopToStart = localStorage.getItem('shorts-loop') !== 'off';

    function setStatus(message, isError = false) {
        status.textContent = message;
        status.classList.toggle('is-error', isError);
    }

    function normalizeVideo(item) {
        return {
            id: String(item.id || ''),
            title: String(item.title || 'Yangi video').slice(0, 120),
            description: String(item.description || '').slice(0, 500),
            sourceUrl: String(item.sourceUrl || '').trim(),
            order: Number(item.order) || 0
        };
    }

    async function loadVideos() {
        try {
            const snapshot = await getDocs(collection(db, 'shortVideos'));
            const cloudVideos = snapshot.docs.map(function (item) {
                return normalizeVideo({ id: item.id, ...item.data() });
            }).filter(function (item) {
                return item.sourceUrl;
            }).sort(function (left, right) {
                return left.order - right.order;
            });
            videos = cloudVideos.length ? cloudVideos : defaultVideos;
            if (!cloudVideos.length) {
                setStatus('Admin hali video qo‘shmagan. Namuna videolar ko‘rsatilmoqda.');
            }
        } catch (error) {
            console.error('Shorts videolari yuklanmadi:', error);
            videos = defaultVideos;
            setStatus('Videolar bazadan yuklanmadi. Namuna videolar ko‘rsatilmoqda.', true);
        }
        renderCurrentVideo();
    }

    function updateAutoNext() {
        autoNextButton.classList.toggle('is-on', autoNext);
        autoNextButton.innerHTML = `<i class="fa-solid ${autoNext ? 'fa-toggle-on' : 'fa-toggle-off'}" aria-hidden="true"></i> Auto Next ${autoNext ? 'ON' : 'OFF'}`;
        autoNextButton.setAttribute('aria-pressed', String(autoNext));
    }

    function updateLoop() {
        loopButton.classList.toggle('is-on', loopToStart);
        loopButton.innerHTML = `<i class="fa-solid ${loopToStart ? 'fa-repeat' : 'fa-arrow-right'}" aria-hidden="true"></i> Boshiga qaytish ${loopToStart ? 'ON' : 'OFF'}`;
        loopButton.setAttribute('aria-pressed', String(loopToStart));
    }

    function subscribeToVideo(videoId) {
        unsubscribeLikes?.();
        unsubscribeOwnLike?.();
        unsubscribeComments?.();

        unsubscribeLikes = onSnapshot(
            collection(db, 'shortLikes', videoId, 'users'),
            function (snapshot) {
                likeCount.textContent = String(snapshot.size);
            },
            function (error) {
                console.error('Like soni yuklanmadi:', error);
                setStatus('Like soni yuklanmadi.', true);
            }
        );

        if (currentUser) {
            unsubscribeOwnLike = onSnapshot(
                doc(db, 'shortLikes', videoId, 'users', currentUser.uid),
                function (snapshot) {
                    liked = snapshot.exists();
                    likeButton.classList.toggle('is-active', liked);
                    likeButton.setAttribute('aria-pressed', String(liked));
                },
                function (error) {
                    console.error('Like holati yuklanmadi:', error);
                    setStatus('Like holati yuklanmadi.', true);
                }
            );
        } else {
            liked = false;
            likeButton.classList.remove('is-active');
            likeButton.setAttribute('aria-pressed', 'false');
        }

        unsubscribeComments = onSnapshot(
            query(collection(db, 'shortComments'), where('videoId', '==', videoId)),
            function (snapshot) {
                const comments = snapshot.docs.map(function (item) {
                    return { id: item.id, ...item.data() };
                }).sort(function (left, right) {
                    const leftTime = left.createdAt?.toMillis?.() || 0;
                    const rightTime = right.createdAt?.toMillis?.() || 0;
                    return leftTime - rightTime;
                });
                commentCount.textContent = String(comments.length);
                commentsList.replaceChildren();
                if (!comments.length) {
                    const empty = document.createElement('p');
                    empty.className = 'shorts-comment';
                    empty.textContent = 'Hozircha kommentariya yo‘q.';
                    commentsList.appendChild(empty);
                    return;
                }
                comments.forEach(function (comment) {
                    const item = document.createElement('article');
                    item.className = 'shorts-comment';
                    const author = document.createElement('strong');
                    author.textContent = comment.authorName || 'Foydalanuvchi';
                    const text = document.createElement('p');
                    text.textContent = comment.text || '';
                    item.append(author, text);
                    commentsList.appendChild(item);
                });
            },
            function (error) {
                console.error('Kommentariyalar yuklanmadi:', error);
                setStatus('Kommentariyalar yuklanmadi.', true);
            }
        );
    }

    function renderCurrentVideo() {
        if (!videos.length) {
            setStatus('Video topilmadi.', true);
            return;
        }
        const selected = videos[currentIndex];
        title.textContent = selected.title;
        description.textContent = selected.description;
        count.textContent = `${currentIndex + 1} / ${videos.length}`;
        video.src = selected.sourceUrl;
        video.load();
        progress.style.width = '0%';
        subscribeToVideo(selected.id);
    }

    async function changeVideo(offset, forcePlay = false) {
        const wasPlaying = forcePlay || !video.paused;
        currentIndex = (currentIndex + offset + videos.length) % videos.length;
        renderCurrentVideo();
        if (wasPlaying) {
            try {
                await video.play();
            } catch (error) {
                console.error('Video avtomatik ishga tushmadi:', error);
            }
        }
    }

    playButton.addEventListener('click', async function () {
        try {
            if (video.paused) await video.play();
            else video.pause();
        } catch (error) {
            console.error('Video boshqarilmadi:', error);
            setStatus('Videoni ishga tushirib bo‘lmadi.', true);
        }
    });

    video.addEventListener('click', function () {
        playButton.click();
    });
    video.addEventListener('play', function () {
        playButton.innerHTML = '<i class="fa-solid fa-pause" aria-hidden="true"></i>';
        playButton.setAttribute('aria-label', 'Pauza');
    });
    video.addEventListener('pause', function () {
        playButton.innerHTML = '<i class="fa-solid fa-play" aria-hidden="true"></i>';
        playButton.setAttribute('aria-label', 'Ijro');
    });
    video.addEventListener('timeupdate', function () {
        if (!video.duration) return;
        progress.style.width = `${video.currentTime / video.duration * 100}%`;
    });
    video.addEventListener('ended', function () {
        if (!autoNext) return;
        if (currentIndex === videos.length - 1 && !loopToStart) return;
        changeVideo(1, true);
    });

    muteButton.addEventListener('click', function () {
        video.muted = !video.muted;
        muteButton.innerHTML = `<i class="fa-solid ${video.muted ? 'fa-volume-xmark' : 'fa-volume-high'}" aria-hidden="true"></i>`;
        muteButton.setAttribute('aria-label', video.muted ? 'Ovozni yoqish' : 'Ovozni o‘chirish');
    });
    previousButton.addEventListener('click', function () { changeVideo(-1); });
    nextButton.addEventListener('click', function () { changeVideo(1); });
    downButton.addEventListener('click', function () { changeVideo(1); });

    autoNextButton.addEventListener('click', function () {
        autoNext = !autoNext;
        localStorage.setItem('shorts-auto-next', autoNext ? 'on' : 'off');
        updateAutoNext();
    });
    loopButton.addEventListener('click', function () {
        loopToStart = !loopToStart;
        localStorage.setItem('shorts-loop', loopToStart ? 'on' : 'off');
        updateLoop();
    });

    likeButton.addEventListener('click', async function () {
        if (!currentUser) {
            setStatus('Like bosish uchun avval hisobingizga kiring.', true);
            return;
        }
        const videoId = videos[currentIndex].id;
        const likeRef = doc(db, 'shortLikes', videoId, 'users', currentUser.uid);
        try {
            if (liked) await deleteDoc(likeRef);
            else await setDoc(likeRef, { likedAt: serverTimestamp() });
        } catch (error) {
            console.error('Like saqlanmadi:', error);
            setStatus('Like saqlanmadi. Qayta urinib ko‘ring.', true);
        }
    });

    commentsButton.addEventListener('click', function () {
        commentsPanel.hidden = false;
        commentInput.focus();
    });
    commentsClose.addEventListener('click', function () {
        commentsPanel.hidden = true;
    });

    commentForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!currentUser) {
            setStatus('Komment yozish uchun avval hisobingizga kiring.', true);
            return;
        }
        const text = commentInput.value.trim();
        if (!text) return;
        commentSubmit.disabled = true;
        try {
            let authorName = currentUser.displayName || currentUser.email || 'Foydalanuvchi';
            try {
                const profile = await getDoc(doc(db, 'userProfiles', currentUser.uid));
                if (profile.exists() && profile.data().name) authorName = profile.data().name;
            } catch (error) {
                console.warn('Profil nomi olinmadi:', error);
            }
            await addDoc(collection(db, 'shortComments'), {
                videoId: videos[currentIndex].id,
                text: text.slice(0, 500),
                authorId: currentUser.uid,
                authorName: authorName.slice(0, 100),
                createdAt: serverTimestamp()
            });
            commentInput.value = '';
            setStatus('Kommentariya yuborildi.');
        } catch (error) {
            console.error('Kommentariya yuborilmadi:', error);
            setStatus('Kommentariya yuborilmadi. Qayta urinib ko‘ring.', true);
        } finally {
            commentSubmit.disabled = false;
        }
    });

    onAuthStateChanged(auth, function (user) {
        currentUser = user;
        if (videos.length) subscribeToVideo(videos[currentIndex].id);
    });

    updateAutoNext();
    updateLoop();
    loadVideos();
}
