import { auth, db } from './firebase-client.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
    collection,
    deleteDoc,
    doc,
    getDocs,
    onSnapshot,
    serverTimestamp,
    setDoc,
    updateDoc
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

const adminEmail = 'imuhammadali747@gmail.com';
const section = document.querySelector('#content-manager');
if (section) {
    const form = document.querySelector('#post-admin-form');
    const idInput = document.querySelector('#post-admin-id');
    const typeInput = document.querySelector('#post-admin-type');
    const textInput = document.querySelector('#post-admin-text');
    const mediaInput = document.querySelector('#post-admin-media');
    const pollEnabledInput = document.querySelector('#post-admin-poll-enabled');
    const pollQuestionInput = document.querySelector('#post-admin-poll-question');
    const pollOptionsInput = document.querySelector('#post-admin-poll-options');
    const pollOptionsList = document.querySelector('#post-admin-poll-options-list');
    const pollAddButton = document.querySelector('#post-admin-poll-add');
    const quizEnabledInput = document.querySelector('#post-admin-quiz-enabled');
    const quizQuestionInput = document.querySelector('#post-admin-quiz-question');
    const quizOptionsInput = document.querySelector('#post-admin-quiz-options');
    const quizCorrectInput = document.querySelector('#post-admin-quiz-correct');
    const quizOptionsList = document.querySelector('#post-admin-quiz-options-list');
    const quizAddButton = document.querySelector('#post-admin-quiz-add');
    const statusInput = document.querySelector('#post-admin-status');
    const scheduledInput = document.querySelector('#post-admin-scheduled');
    const pinnedInput = document.querySelector('#post-admin-pinned');
    const twentyFourHourInput = document.querySelector('#post-admin-24h');
    const status = document.querySelector('#post-admin-save-status');
    const list = document.querySelector('#post-admin-list');
    const comments = document.querySelector('#post-admin-comments');
    const stats = document.querySelector('#post-admin-stats');
    const cancelButton = document.querySelector('#post-admin-cancel');
    const preview = document.querySelector('#post-admin-preview');

    let posts = [];
    let postComments = [];
    let currentUser = null;
    let unsubscribePosts;
    let unsubscribeComments;

    function syncOptionValues(container, hiddenInput, correctInput = null) {
        const rows = [...container.querySelectorAll('.post-admin-option-row')];
        hiddenInput.value = rows.map(row => row.querySelector('input[type="text"]').value.trim()).filter(Boolean).join(', ');
        if (correctInput) {
            const selected = container.querySelector('input[type="radio"]:checked');
            correctInput.value = selected
                ? String([...rows].indexOf(selected.closest('.post-admin-option-row')))
                : '0';
        }
        rows.forEach(function (row) {
            const removeButton = row.querySelector('.post-admin-remove-option');
            removeButton.disabled = rows.length <= 2;
        });
        updatePreview();
    }

    function renderOptionRows(container, hiddenInput, values, correctInput = null) {
        container.replaceChildren();
        const optionValues = values.length ? values : [''];
        optionValues.forEach(function (value, index) {
            const row = document.createElement('div');
            row.className = 'post-admin-option-row';
            if (correctInput) {
                const radio = document.createElement('input');
                radio.type = 'radio';
                radio.name = 'post-admin-quiz-correct-option';
                radio.checked = index === Number(correctInput.value);
                radio.setAttribute('aria-label', `${index + 1}-javob to‘g‘ri`);
                radio.addEventListener('change', () => syncOptionValues(container, hiddenInput, correctInput));
                row.appendChild(radio);
            }
            const input = document.createElement('input');
            input.type = 'text';
            input.maxLength = 120;
            input.value = value;
            input.placeholder = `${container === pollOptionsList ? 'Poll' : 'Quiz'} javobi ${index + 1}`;
            input.addEventListener('input', () => syncOptionValues(container, hiddenInput, correctInput));
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'post-admin-remove-option';
            remove.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i>';
            remove.setAttribute('aria-label', 'Javobni o‘chirish');
            remove.addEventListener('click', function () {
                row.remove();
                syncOptionValues(container, hiddenInput, correctInput);
            });
            row.append(input, remove);
            container.appendChild(row);
        });
        syncOptionValues(container, hiddenInput, correctInput);
    }

    function setBuilderEnabled(builder, enabled) {
        builder.classList.toggle('is-disabled', !enabled);
        builder.querySelectorAll('input, button').forEach(function (control) {
            control.disabled = !enabled && !control.matches('.post-admin-toggle input');
        });
    }

    function updateBuilderToggles() {
        const pollEnabled = pollEnabledInput.checked;
        const quizEnabled = quizEnabledInput.checked;
        setBuilderEnabled(pollOptionsList.closest('.post-admin-builder'), pollEnabled);
        setBuilderEnabled(quizOptionsList.closest('.post-admin-builder'), quizEnabled);
        if (pollEnabled && typeInput.value !== 'poll') typeInput.value = 'poll';
        if (quizEnabled && typeInput.value !== 'quiz') typeInput.value = 'quiz';
        if (!pollEnabled && typeInput.value === 'poll') typeInput.value = 'text';
        if (!quizEnabled && typeInput.value === 'quiz') typeInput.value = 'text';
        updatePreview();
    }

    function resetOptionBuilders() {
        pollEnabledInput.checked = false;
        quizEnabledInput.checked = false;
        pollQuestionInput.value = '';
        quizQuestionInput.value = '';
        quizCorrectInput.value = '0';
        renderOptionRows(pollOptionsList, pollOptionsInput, ['Ha', 'Yo‘q']);
        renderOptionRows(quizOptionsList, quizOptionsInput, ['A', 'B', 'C'], quizCorrectInput);
        updateBuilderToggles();
    }

    function setStatus(message, isError = false) {
        status.textContent = message;
        status.classList.toggle('is-error', isError);
    }

    function resetForm() {
        form.reset();
        idInput.value = '';
        statusInput.value = 'published';
        typeInput.value = 'text';
        cancelButton.hidden = true;
        resetOptionBuilders();
        updatePreview();
    }

    function updatePreview() {
        const type = typeInput.value;
        const text = type === 'poll'
            ? pollQuestionInput.value.trim()
            : type === 'quiz'
                ? quizQuestionInput.value.trim()
                : textInput.value.trim();
        preview.replaceChildren();
        const card = document.createElement('article');
        card.className = 'post-admin-preview-card';
        const heading = document.createElement('strong');
        heading.textContent = type === 'text' ? 'Matnli post' : type.toUpperCase();
        const body = document.createElement('p');
        body.textContent = text || (
            type === 'poll'
                ? 'Poll savoli bu yerda ko‘rinadi.'
                : type === 'quiz'
                    ? 'Quiz savoli bu yerda ko‘rinadi.'
                    : 'Post matni bu yerda ko‘rinadi.'
        );
        card.append(heading, body);
        if (mediaInput.value.trim() && ['image', 'gif', 'video'].includes(type)) {
            const media = document.createElement(type === 'video' ? 'video' : 'img');
            media.src = mediaInput.value.trim();
            if (type === 'video') media.controls = true;
            card.appendChild(media);
        }
        if (type === 'poll') {
            const options = parseOptions(pollOptionsInput.value);
            if (options.length) {
                const listElement = document.createElement('ul');
                options.forEach(option => {
                    const item = document.createElement('li');
                    item.textContent = option;
                    listElement.appendChild(item);
                });
                card.appendChild(listElement);
            }
        }
        if (type === 'quiz') {
            const question = document.createElement('strong');
            question.textContent = text || 'Quiz savoli';
            card.appendChild(question);
            const optionList = document.createElement('ul');
            parseOptions(quizOptionsInput.value).forEach(option => {
                const item = document.createElement('li');
                item.textContent = option;
                optionList.appendChild(item);
            });
            card.appendChild(optionList);
        }
        preview.appendChild(card);
    }

    function parseOptions(value) {
        return value.split(',').map(item => item.trim()).filter(Boolean).slice(0, 10);
    }

    function createMedia(type, sourceUrl) {
        if (!sourceUrl || !['image', 'gif', 'video'].includes(type)) return [];
        return [{
            media_type: type,
            source_url: sourceUrl,
            thumbnail_url: '',
            order: 0
        }];
    }

    function createPostData() {
        const type = typeInput.value;
        const sourceUrl = mediaInput.value.trim();
        const pollOptions = parseOptions(pollOptionsInput.value);
        const quizOptions = parseOptions(quizOptionsInput.value);
        const statusValue = statusInput.value;
        const scheduledAt = scheduledInput.value ? new Date(scheduledInput.value) : null;
        const now = new Date();
        const data = {
            author_id: currentUser?.uid || '',
            author_name: currentUser?.displayName || currentUser?.email || 'Admin',
            type,
            text: textInput.value.trim(),
            media: createMedia(type, sourceUrl),
            status: statusValue,
            scheduled_at: statusValue === 'scheduled' && scheduledAt ? scheduledAt : null,
            published_at: statusValue === 'published' ? now : null,
            expires_at: twentyFourHourInput.checked
                ? new Date(now.getTime() + 24 * 60 * 60 * 1000)
                : null,
            pinned: pinnedInput.checked,
            created_at: serverTimestamp(),
            updated_at: serverTimestamp()
        };
        if (type === 'poll') {
            data.poll = { question: pollQuestionInput.value.trim(), options: pollOptions };
        }
        if (type === 'quiz') {
            data.quiz = {
                question: quizQuestionInput.value.trim(),
                options: quizOptions,
                correct_option: Number(quizCorrectInput.value)
            };
        }
        return data;
    }

    async function savePost(event) {
        event.preventDefault();
        const type = typeInput.value;
        if (type === 'poll' && parseOptions(pollOptionsInput.value).length < 2) {
            setStatus('Poll uchun kamida 2 variant kiriting.', true);
            return;
        }
        if (type === 'quiz') {
            const options = parseOptions(quizOptionsInput.value);
            if (!quizQuestionInput.value.trim() || options.length < 2 ||
                Number(quizCorrectInput.value) >= options.length) {
                setStatus('Quiz savoli, variantlari va to‘g‘ri javobini tekshiring.', true);
                return;
            }
        }
        const saveButton = form.querySelector('button[type="submit"]');
        saveButton.disabled = true;
        try {
            const postId = idInput.value || doc(collection(db, 'posts')).id;
            const data = createPostData();
            const existing = posts.find(post => post.id === postId);
            if (existing) {
                data.created_at = existing.created_at || serverTimestamp();
            }
            await setDoc(doc(db, 'posts', postId), data, { merge: true });
            const media = data.media[0];
            if (media) {
                await setDoc(doc(db, 'post_media', `${postId}-media`), {
                    post_id: postId,
                    media_type: media.media_type,
                    source_url: media.source_url,
                    thumbnail_url: '',
                    order: 0,
                    created_at: existing?.created_at || serverTimestamp(),
                    updated_at: serverTimestamp()
                }, { merge: true });
            }
            resetForm();
            setStatus('Post saqlandi.');
        } catch (error) {
            console.error('Post saqlanmadi:', error);
            setStatus('Post saqlanmadi. Qayta urinib ko‘ring.', true);
        } finally {
            saveButton.disabled = false;
        }
    }

    async function loadStats(post) {
        const [reactions, commentsSnapshot, bookmarks, views] = await Promise.all([
            getDocs(collection(db, 'post_reactions', post.id, 'users')),
            getDocs(collection(db, 'post_comments')),
            getDocs(collection(db, 'post_bookmarks', post.id, 'users')),
            getDocs(collection(db, 'post_views', post.id, 'users'))
        ]);
        const reactionDocs = reactions.docs.map(item => item.data());
        const commentCount = commentsSnapshot.docs.filter(item => item.data().post_id === post.id).length;
        const viewCount = views.docs.reduce((sum, item) => sum + (Number(item.data().view_count) || 0), 0);
        return {
            likes: reactionDocs.filter(item => item.reaction === 'like').length,
            dislikes: reactionDocs.filter(item => item.reaction === 'dislike').length,
            comments: commentCount,
            bookmarks: bookmarks.size,
            views: viewCount
        };
    }

    async function renderPosts() {
        list.replaceChildren();
        stats.replaceChildren();
        if (!posts.length) {
            const empty = document.createElement('p');
            empty.className = 'empty-state';
            empty.textContent = 'Hozircha postlar yo‘q.';
            list.appendChild(empty);
            return;
        }
        for (const post of posts) {
            const card = document.createElement('article');
            card.className = 'post-admin-card';
            const title = document.createElement('h4');
            title.textContent = post.text || post.quiz?.question || post.poll?.question || 'Post';
            const meta = document.createElement('small');
            meta.textContent = `${post.type} · ${post.status}${post.pinned ? ' · Mahkamlangan' : ''}`;
            const actions = document.createElement('div');
            actions.className = 'post-admin-actions';
            const edit = document.createElement('button');
            edit.type = 'button';
            edit.innerHTML = '<i class="fa-solid fa-pen" aria-hidden="true"></i> Tahrirlash';
            edit.addEventListener('click', function () {
                idInput.value = post.id;
                typeInput.value = post.type || 'text';
                textInput.value = post.text || '';
                mediaInput.value = post.media?.[0]?.source_url || '';
                pollEnabledInput.checked = post.type === 'poll';
                pollQuestionInput.value = post.poll?.question || '';
                renderOptionRows(pollOptionsList, pollOptionsInput, post.poll?.options || ['Ha', 'Yo‘q']);
                quizEnabledInput.checked = post.type === 'quiz';
                quizQuestionInput.value = post.quiz?.question || '';
                quizCorrectInput.value = String(post.quiz?.correct_option || 0);
                renderOptionRows(
                    quizOptionsList,
                    quizOptionsInput,
                    post.quiz?.options || ['A', 'B', 'C'],
                    quizCorrectInput
                );
                statusInput.value = post.status || 'published';
                scheduledInput.value = post.scheduled_at?.toDate
                    ? post.scheduled_at.toDate().toISOString().slice(0, 16)
                    : '';
                pinnedInput.checked = post.pinned === true;
                twentyFourHourInput.checked = Boolean(post.expires_at);
                cancelButton.hidden = false;
                updateBuilderToggles();
                updatePreview();
                form.scrollIntoView({ behavior: 'smooth', block: 'center' });
            });
            const pin = document.createElement('button');
            pin.type = 'button';
            pin.innerHTML = `<i class="fa-solid fa-thumbtack" aria-hidden="true"></i> ${post.pinned ? 'Mahkamlamani olib tashlash' : 'Mahkamlash'}`;
            pin.addEventListener('click', async function () {
                await updateDoc(doc(db, 'posts', post.id), {
                    pinned: !post.pinned,
                    updated_at: serverTimestamp()
                });
            });
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'is-danger';
            remove.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i> O‘chirish';
            remove.addEventListener('click', async function () {
                if (!window.confirm('Postni o‘chirmoqchimisiz?')) return;
                await deleteDoc(doc(db, 'posts', post.id));
            });
            actions.append(edit, pin, remove);
            card.append(title, meta, actions);
            list.appendChild(card);

            const postStats = await loadStats(post);
            const statCard = document.createElement('article');
            statCard.className = 'post-admin-stat-card';
            statCard.innerHTML = `<strong>${post.text || post.quiz?.question || post.poll?.question || 'Post'}</strong><span>Like ${postStats.likes} · Dislike ${postStats.dislikes} · Komment ${postStats.comments} · Saqlash ${postStats.bookmarks} · Ko‘rish ${postStats.views}</span>`;
            stats.appendChild(statCard);
        }
    }

    function renderComments() {
        comments.replaceChildren();
        if (!postComments.length) {
            const empty = document.createElement('p');
            empty.className = 'empty-state';
            empty.textContent = 'Kommentariyalar yo‘q.';
            comments.appendChild(empty);
            return;
        }
        postComments.forEach(function (comment) {
            const card = document.createElement('article');
            card.className = 'post-admin-comment';
            const heading = document.createElement('h4');
            heading.textContent = comment.author_name || 'Foydalanuvchi';
            const text = document.createElement('p');
            text.textContent = comment.content;
            const meta = document.createElement('small');
            meta.textContent = comment.hidden ? 'Yashirilgan' : 'Ko‘rinadigan';
            const toggle = document.createElement('button');
            toggle.type = 'button';
            toggle.innerHTML = comment.hidden
                ? '<i class="fa-solid fa-eye" aria-hidden="true"></i> Ko‘rsatish'
                : '<i class="fa-solid fa-eye-slash" aria-hidden="true"></i> Yashirish';
            toggle.addEventListener('click', async function () {
                await updateDoc(doc(db, 'post_comments', comment.id), {
                    hidden: !comment.hidden,
                    updated_at: serverTimestamp()
                });
            });
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i> O‘chirish';
            remove.addEventListener('click', async function () {
                if (!window.confirm('Kommentni o‘chirmoqchimisiz?')) return;
                await deleteDoc(doc(db, 'post_comments', comment.id));
            });
            card.append(heading, text, meta, toggle, remove);
            comments.appendChild(card);
        });
    }

    form.addEventListener('submit', savePost);
    cancelButton.addEventListener('click', resetForm);
    [typeInput, textInput, mediaInput, pollQuestionInput, quizQuestionInput]
        .forEach(input => input.addEventListener('input', updatePreview));

    pollEnabledInput.addEventListener('change', function () {
        if (pollEnabledInput.checked) quizEnabledInput.checked = false;
        updateBuilderToggles();
    });
    quizEnabledInput.addEventListener('change', function () {
        if (quizEnabledInput.checked) pollEnabledInput.checked = false;
        updateBuilderToggles();
    });
    typeInput.addEventListener('change', function () {
        pollEnabledInput.checked = typeInput.value === 'poll';
        quizEnabledInput.checked = typeInput.value === 'quiz';
        updateBuilderToggles();
    });
    pollAddButton.addEventListener('click', function () {
        const rows = pollOptionsList.querySelectorAll('.post-admin-option-row');
        renderOptionRows(
            pollOptionsList,
            pollOptionsInput,
            [...rows].map(row => row.querySelector('input[type="text"]').value)
                .concat('')
        );
    });
    quizAddButton.addEventListener('click', function () {
        const rows = quizOptionsList.querySelectorAll('.post-admin-option-row');
        renderOptionRows(
            quizOptionsList,
            quizOptionsInput,
            [...rows].map(row => row.querySelector('input[type="text"]').value)
                .concat(''),
            quizCorrectInput
        );
    });

    onAuthStateChanged(auth, async function (user) {
        currentUser = user;
        let canManagePosts = user?.email?.toLowerCase() === adminEmail;
        if (user && !canManagePosts) {
            try {
                const token = await user.getIdTokenResult();
                canManagePosts = Array.isArray(token.claims.adminSections) &&
                    token.claims.adminSections.includes('content-manager');
            } catch (error) {
                console.error('Post ruxsati tekshirilmadi:', error);
            }
        }
        if (currentUser !== user) return;
        if (!canManagePosts) {
            setStatus('Post boshqaruvi uchun admin hisobiga kiring.', true);
            return;
        }
        unsubscribePosts?.();
        unsubscribeComments?.();
        unsubscribePosts = onSnapshot(collection(db, 'posts'), function (snapshot) {
            posts = snapshot.docs.map(item => ({ id: item.id, ...item.data() }))
                .sort((left, right) => (right.published_at?.toMillis?.() || 0) - (left.published_at?.toMillis?.() || 0));
            renderPosts();
        });
        unsubscribeComments = onSnapshot(collection(db, 'post_comments'), function (snapshot) {
            postComments = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
            renderComments();
        });
    });

    resetForm();
}
