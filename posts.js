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

const feed = document.querySelector('#posts-feed');
if (feed) {
    let currentUser = null;
    let posts = [];
    let commentsByPost = new Map();
    let unsubscribeComments = [];

    function formatDate(timestamp) {
        const date = timestamp?.toDate ? timestamp.toDate() : new Date(timestamp || Date.now());
        if (Number.isNaN(date.getTime())) return '';
        return date.toLocaleDateString('uz-UZ', { day: 'numeric', month: 'long' });
    }

    function getAuthorName() {
        return currentUser?.displayName || currentUser?.email?.split('@')[0] || 'Foydalanuvchi';
    }

    async function createReplyAndMentionNotifications(postId, commentId, parentCommentId, content) {
        const parentComment = (commentsByPost.get(postId) || [])
            .find(comment => comment.id === parentCommentId);
        const recipients = new Map();
        if (parentComment?.user_id && parentComment.user_id !== currentUser.uid) {
            recipients.set(parentComment.user_id, 'comment_reply');
        }

        const mentions = [...content.matchAll(/@([A-Za-z0-9_-]{2,128})/g)]
            .map(match => match[1])
            .filter(Boolean);
        mentions.forEach(function (username) {
            if (username !== currentUser.uid) recipients.set(username, 'mention');
        });

        await Promise.all([...recipients.entries()].map(async function ([recipientId, type]) {
            await addDoc(collection(db, 'post_mentions'), {
                post_id: postId,
                comment_id: commentId,
                mentioned_user_id: recipientId,
                mentioned_by_user_id: currentUser.uid,
                created_at: serverTimestamp()
            });
            await addDoc(collection(db, 'post_notifications'), {
                type,
                post_id: postId,
                comment_id: commentId,
                recipient_id: recipientId,
                actor_id: currentUser.uid,
                actor_name: getAuthorName(),
                message: type === 'mention'
                    ? `${getAuthorName()} sizni kommentariyada belgiladi.`
                    : `${getAuthorName()} kommentingizga javob yozdi.`,
                read: false,
                created_at: serverTimestamp(),
                read_at: null
            });
        }));
    }

    function setStatus(message) {
        feed.dataset.status = message;
    }

    function createAction(icon, label, count, active = false) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `post-action${active ? ' is-active' : ''}`;
        button.innerHTML = `<i class="fa-solid ${icon}" aria-hidden="true"></i><span>${label}</span><b>${count}</b>`;
        return button;
    }

    async function loadPostCounts(postId) {
        const [reactions, comments, bookmarks, views] = await Promise.all([
            getDocs(collection(db, 'post_reactions', postId, 'users')),
            getDocs(query(
                collection(db, 'post_comments'),
                where('post_id', '==', postId),
                where('hidden', '==', false)
            )),
            getDocs(collection(db, 'post_bookmarks', postId, 'users')),
            getDocs(collection(db, 'post_views', postId, 'users'))
        ]);
        const reactionDocs = reactions.docs.map(item => item.data());
        const commentCount = comments.docs.filter(item => item.data().post_id === postId && item.data().hidden !== true).length;
        const viewCount = views.docs.reduce((sum, item) => sum + (Number(item.data().view_count) || 0), 0);
        return {
            likes: reactionDocs.filter(item => item.reaction === 'like').length,
            dislikes: reactionDocs.filter(item => item.reaction === 'dislike').length,
            comments: commentCount,
            bookmarks: bookmarks.size,
            views: viewCount
        };
    }

    async function getOwnReaction(postId) {
        if (!currentUser) return '';
        const snapshot = await getDoc(doc(db, 'post_reactions', postId, 'users', currentUser.uid));
        return snapshot.exists() ? snapshot.data().reaction : '';
    }

    async function toggleReaction(postId, reaction, button, otherButton) {
        if (!currentUser) {
            setStatus('Reaksiya bosish uchun avval hisobingizga kiring.');
            return;
        }
        const ref = doc(db, 'post_reactions', postId, 'users', currentUser.uid);
        const snapshot = await getDoc(ref);
        const currentReaction = snapshot.exists() ? snapshot.data().reaction : '';
        try {
            if (currentReaction === reaction) {
                await deleteDoc(ref);
                button.classList.remove('is-active');
            } else {
                await setDoc(ref, {
                    reaction,
                    created_at: snapshot.exists() ? snapshot.data().created_at : serverTimestamp(),
                    updated_at: serverTimestamp()
                });
                button.classList.add('is-active');
                otherButton.classList.remove('is-active');
            }
            renderPosts();
        } catch (error) {
            console.error('Reaksiya saqlanmadi:', error);
            setStatus('Reaksiya saqlanmadi.');
        }
    }

    async function toggleBookmark(postId, button) {
        if (!currentUser) {
            setStatus('Saqlash uchun avval hisobingizga kiring.');
            return;
        }
        const ref = doc(db, 'post_bookmarks', postId, 'users', currentUser.uid);
        const snapshot = await getDoc(ref);
        try {
            if (snapshot.exists()) {
                await deleteDoc(ref);
                button.classList.remove('is-active');
            } else {
                await setDoc(ref, { saved_at: serverTimestamp(), updated_at: serverTimestamp() });
                button.classList.add('is-active');
            }
        } catch (error) {
            console.error('Bookmark saqlanmadi:', error);
            setStatus('Post saqlanmadi.');
        }
    }

    async function recordView(postId) {
        if (!currentUser) return;
        const viewKey = `post-view-${currentUser.uid}-${postId}`;
        if (sessionStorage.getItem(viewKey)) return;
        const ref = doc(db, 'post_views', postId, 'users', currentUser.uid);
        try {
            const snapshot = await getDoc(ref);
            const viewCount = snapshot.exists() ? Number(snapshot.data().view_count) || 0 : 0;
            await setDoc(ref, {
                view_count: viewCount + 1,
                last_viewed_at: serverTimestamp()
            });
            sessionStorage.setItem(viewKey, '1');
        } catch (error) {
            console.warn('Post ko‘rish soni saqlanmadi:', error);
        }
    }

    function createMedia(media) {
        if (!Array.isArray(media) || !media.length) return null;
        const item = media[0];
        const url = item.source_url || item.url;
        if (!url) return null;
        if (item.media_type === 'video') {
            const video = document.createElement('video');
            video.className = 'post-media post-media-video';
            video.src = url;
            video.poster = item.thumbnail_url || '';
            video.controls = true;
            video.preload = 'metadata';
            video.playsInline = true;
            return video;
        }
        const image = document.createElement('img');
        image.className = 'post-media';
        image.src = url;
        image.alt = item.alt || '';
        image.loading = 'lazy';
        return image;
    }

    function createPoll(post, card) {
        const poll = post.poll || {};
        const options = Array.isArray(poll.options) ? poll.options : [];
        if (!options.length) return;
        const container = document.createElement('div');
        container.className = 'post-poll';
        options.forEach(function (option, index) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = option;
            button.addEventListener('click', async function () {
                if (!currentUser) {
                    setStatus('So‘rovnomada ovoz berish uchun hisobingizga kiring.');
                    return;
                }
                try {
                    await setDoc(doc(db, 'post_poll_votes', post.id, 'users', currentUser.uid), {
                        selected_option: index,
                        created_at: serverTimestamp(),
                        updated_at: serverTimestamp()
                    });
                    container.querySelectorAll('button').forEach(item => item.classList.remove('is-selected'));
                    button.classList.add('is-selected');
                } catch (error) {
                    console.error('Ovoz saqlanmadi:', error);
                    setStatus('Ovoz saqlanmadi.');
                }
            });
            container.appendChild(button);
        });
        card.appendChild(container);
    }

    function createQuiz(post, card) {
        const quiz = post.quiz || {};
        const options = Array.isArray(quiz.options) ? quiz.options : [];
        if (!options.length) return;
        const container = document.createElement('div');
        container.className = 'post-quiz';
        const question = document.createElement('strong');
        question.textContent = quiz.question || 'Viktorina';
        container.appendChild(question);
        options.forEach(function (option, index) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = option;
            button.addEventListener('click', async function () {
                if (!currentUser) {
                    setStatus('Viktorinada javob berish uchun hisobingizga kiring.');
                    return;
                }
                try {
                    await setDoc(doc(db, 'post_quiz_answers', post.id, 'users', currentUser.uid), {
                        selected_option: index,
                        answered_at: serverTimestamp()
                    });
                    container.querySelectorAll('button').forEach(item => item.classList.remove('is-selected'));
                    button.classList.add('is-selected');
                    if (Number(quiz.correct_option) === index) setStatus('To‘g‘ri javob!');
                    else setStatus('Noto‘g‘ri javob. Qayta urinib ko‘ring.');
                } catch (error) {
                    console.error('Quiz javobi saqlanmadi:', error);
                    setStatus('Javob saqlanmadi.');
                }
            });
            container.appendChild(button);
        });
        card.appendChild(container);
    }

    function renderComments(postId, container) {
        const comments = commentsByPost.get(postId) || [];
        container.replaceChildren();
        comments.filter(comment => !comment.parent_comment_id).forEach(function (comment) {
            const commentElement = document.createElement('article');
            commentElement.className = 'post-comment';
            const author = document.createElement('strong');
            author.textContent = comment.author_name || 'Foydalanuvchi';
            const text = document.createElement('p');
            text.textContent = comment.content;
            const replyButton = document.createElement('button');
            replyButton.type = 'button';
            replyButton.textContent = 'Javob berish';
            replyButton.addEventListener('click', function () {
                const form = container.closest('.post-card').querySelector('.post-comment-form');
                form.dataset.replyTo = comment.id;
                form.querySelector('input').placeholder = `${comment.author_name || 'Foydalanuvchi'} ga javob...`;
                form.querySelector('input').focus();
            });
            commentElement.append(author, text, replyButton);
            comments.filter(reply => reply.parent_comment_id === comment.id).forEach(function (reply) {
                const replyElement = document.createElement('article');
                replyElement.className = 'post-comment is-reply';
                const replyAuthor = document.createElement('strong');
                replyAuthor.textContent = reply.author_name || 'Foydalanuvchi';
                const replyText = document.createElement('p');
                replyText.textContent = reply.content;
                replyElement.append(replyAuthor, replyText);
                commentElement.appendChild(replyElement);
            });
            container.appendChild(commentElement);
        });
    }

    function subscribeComments(postId) {
        const unsubscribe = onSnapshot(query(
            collection(db, 'post_comments'),
            where('post_id', '==', postId),
            where('hidden', '==', false)
        ), function (snapshot) {
            commentsByPost.set(postId, snapshot.docs
                .map(item => ({ id: item.id, ...item.data() }))
                .filter(item => item.post_id === postId && item.hidden !== true)
                .sort((left, right) => (left.created_at?.toMillis?.() || 0) - (right.created_at?.toMillis?.() || 0)));
            const commentsContainer = feed.querySelector(`[data-comments="${postId}"]`);
            if (commentsContainer) renderComments(postId, commentsContainer);
        });
        unsubscribeComments.push(unsubscribe);
    }

    async function renderPosts() {
        feed.replaceChildren();
        const heading = document.createElement('div');
        heading.className = 'posts-feed-heading';
        heading.innerHTML = '<h3>Postlar lentasi</h3><span>Yangi postlar va yangiliklar</span>';
        feed.appendChild(heading);

        const visiblePosts = posts.filter(function (post) {
            if (post.status !== 'published') return false;
            if (post.expires_at && post.expires_at.toMillis?.() <= Date.now()) return false;
            return true;
        }).sort(function (left, right) {
            if (Boolean(left.pinned) !== Boolean(right.pinned)) return left.pinned ? -1 : 1;
            return (right.published_at?.toMillis?.() || 0) - (left.published_at?.toMillis?.() || 0);
        });

        if (!visiblePosts.length) {
            const empty = document.createElement('p');
            empty.className = 'post-empty';
            empty.textContent = 'Hozircha postlar yo‘q.';
            feed.appendChild(empty);
            return;
        }

        for (const post of visiblePosts) {
            const card = document.createElement('article');
            card.className = `post-card${post.pinned ? ' is-pinned' : ''}`;
            const header = document.createElement('header');
            header.className = 'post-card-header';
            const avatar = document.createElement('span');
            avatar.className = 'post-author-avatar';
            avatar.textContent = (post.author_name || 'YN').slice(0, 2).toUpperCase();
            const author = document.createElement('div');
            author.className = 'post-author';
            author.innerHTML = `<strong>${post.author_name || 'Yaxshi Niyat'}</strong><small>${formatDate(post.published_at || post.created_at)}</small>`;
            header.append(avatar, author);
            card.appendChild(header);

            if (post.text) {
                const text = document.createElement('p');
                text.className = 'post-text';
                text.textContent = post.text;
                card.appendChild(text);
            }
            const media = createMedia(post.media);
            if (media) card.appendChild(media);
            if (post.type === 'poll') createPoll(post, card);
            if (post.type === 'quiz') createQuiz(post, card);

            const counts = await loadPostCounts(post.id);
            const ownReaction = await getOwnReaction(post.id);
            const likeButton = createAction('fa-heart', 'Like', counts.likes, ownReaction === 'like');
            const dislikeButton = createAction('fa-thumbs-down', 'Dislike', counts.dislikes, ownReaction === 'dislike');
            const commentButton = createAction('fa-comment', 'Komment', counts.comments);
            const shareButton = createAction('fa-share-nodes', 'Ulashish', '');
            const bookmarkButton = createAction('fa-bookmark', 'Saqlash', counts.bookmarks);
            const views = createAction('fa-eye', 'Ko‘rish', counts.views);

            likeButton.addEventListener('click', () => toggleReaction(post.id, 'like', likeButton, dislikeButton));
            dislikeButton.addEventListener('click', () => toggleReaction(post.id, 'dislike', dislikeButton, likeButton));
            commentButton.addEventListener('click', () => {
                const commentsElement = card.querySelector('.post-comments');
                commentsElement.hidden = !commentsElement.hidden;
            });
            shareButton.addEventListener('click', async function () {
                const url = `${window.location.href.split('#')[0]}#post-${post.id}`;
                try {
                    if (navigator.share) await navigator.share({ title: post.text || 'Yaxshi Niyat post', url });
                    else {
                        await navigator.clipboard.writeText(url);
                        setStatus('Post havolasi nusxalandi.');
                    }
                } catch (error) {
                    console.warn('Post ulashilmadi:', error);
                }
            });
            bookmarkButton.addEventListener('click', () => toggleBookmark(post.id, bookmarkButton));

            const actions = document.createElement('div');
            actions.className = 'post-actions';
            actions.append(likeButton, dislikeButton, commentButton, shareButton, bookmarkButton, views);
            card.appendChild(actions);

            const commentsContainer = document.createElement('div');
            commentsContainer.className = 'post-comments';
            commentsContainer.dataset.comments = post.id;
            commentsContainer.hidden = true;
            const form = document.createElement('form');
            form.className = 'post-comment-form';
            form.dataset.replyTo = '';
            const input = document.createElement('input');
            input.type = 'text';
            input.maxLength = 1000;
            input.placeholder = 'Komment yozing...';
            input.required = true;
            const submit = document.createElement('button');
            submit.type = 'submit';
            submit.textContent = 'Yuborish';
            form.append(input, submit);
            form.addEventListener('submit', async function (event) {
                event.preventDefault();
                if (!currentUser) {
                    setStatus('Komment yozish uchun hisobingizga kiring.');
                    return;
                }
                const content = input.value.trim();
                if (!content) return;
                submit.disabled = true;
                try {
                    const commentRef = await addDoc(collection(db, 'post_comments'), {
                        post_id: post.id,
                        user_id: currentUser.uid,
                        parent_comment_id: form.dataset.replyTo || '',
                        content,
                        author_name: getAuthorName(),
                        hidden: false,
                        created_at: serverTimestamp(),
                        updated_at: serverTimestamp()
                    });
                    if (form.dataset.replyTo || content.includes('@')) {
                        await createReplyAndMentionNotifications(
                            post.id,
                            commentRef.id,
                            form.dataset.replyTo || '',
                            content
                        );
                    }
                    input.value = '';
                    form.dataset.replyTo = '';
                    input.placeholder = 'Komment yozing...';
                    setStatus('Komment yuborildi.');
                } catch (error) {
                    console.error('Komment yuborilmadi:', error);
                    setStatus('Komment yuborilmadi.');
                } finally {
                    submit.disabled = false;
                }
            });
            commentsContainer.append(form);
            card.appendChild(commentsContainer);
            feed.appendChild(card);
            subscribeComments(post.id);
            recordView(post.id);
        }
    }

    async function loadPosts() {
        try {
            const snapshot = await getDocs(query(
                collection(db, 'posts'),
                where('status', '==', 'published')
            ));
            posts = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
            await renderPosts();
        } catch (error) {
            console.error('Postlar yuklanmadi:', error);
            feed.innerHTML = '<p class="post-empty">Postlar hozircha yuklanmadi.</p>';
        }
    }

    onAuthStateChanged(auth, function (user) {
        currentUser = user;
        if (posts.length) renderPosts();
    });

    loadPosts();
}
