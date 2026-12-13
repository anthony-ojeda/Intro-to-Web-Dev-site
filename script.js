(() => {
    // Navbar JS for all pages
    function loadNavbar() {
        const navbarContainer = document.getElementById('navbar');
        if (!navbarContainer) return;

        fetch('navbar.html')
            .then(response => {
                if (!response.ok) {
                    throw new Error(`Unable to load navbar.html (${response.status})`);
                }
                return response.text();
            })
            .then(html => {
                navbarContainer.innerHTML = html;
                initNavbar(navbarContainer);
            })
            .catch(error => {
                console.error(error);
                navbarContainer.textContent = 'Navigation unavailable.';
            });
    }

    function initNavbar(navbarContainer) {
        const nav = navbarContainer.querySelector('nav');
        const menuToggle = navbarContainer.querySelector('.mobile-menu-toggle');
        const topicsItem = navbarContainer.querySelector('#dropdown');
        const topicsToggle = topicsItem?.querySelector(':scope > .topics-toggle');
        if (!nav || !menuToggle || !topicsItem || !topicsToggle) return;

        const mobileBreakpoint = window.matchMedia('(max-width: 767px)');
        // ARIA and CSS are synced for the dropdown menu on mobile; desktop does not use ARIA but the two remain synced
        const setTopicsOpen = open => {
            topicsItem.classList.toggle('is-open', open);
            topicsToggle.setAttribute('aria-expanded', String(open));
        };
        const setMenuOpen = open => {
            nav.classList.toggle('is-open', open);
            menuToggle.setAttribute('aria-expanded', String(open));
            menuToggle.setAttribute('aria-label', open ? 'Close site menu' : 'Open site menu');
            // When menu is closed, dropdown also closes
            if (!open) setTopicsOpen(false);
        };

        menuToggle.addEventListener('click', () => {
            setMenuOpen(menuToggle.getAttribute('aria-expanded') !== 'true');
        });

        topicsToggle.addEventListener('click', () => {
            setTopicsOpen(!topicsItem.classList.contains('is-open'));
        });

        document.addEventListener('click', event => {
            // Dismisses menu/dropdown if user clicks elsewhere
            if (!nav.contains(event.target)) setMenuOpen(false);
        });

        document.addEventListener('keydown', event => {
            if (event.key !== 'Escape') return;
            // Closes the dropdown if it is open; on mobile, it closes the menu if dropdown is closed. Does nothing if dropdown/menu are closed
            if (topicsItem.classList.contains('is-open')) {
                setTopicsOpen(false);
                topicsToggle.focus();
            } else if (mobileBreakpoint.matches && nav.classList.contains('is-open')) {
                setMenuOpen(false);
                menuToggle.focus();
            }
        });

        // Close the menu and dropdown whenever viewport crosses mobile breakpoint
        mobileBreakpoint.addEventListener('change', () => setMenuOpen(false));
    }

    function initQuiz() {
        const quizIntro = document.getElementById('quiz-intro');
        const startQuizButton = document.getElementById('start-quiz');
        const quizForm = document.getElementById('quiz-form');
        const quizTimer = document.getElementById('quiz-timer');
        const quizResults = document.getElementById('quiz-results');
        // The script runs on all pages, but quiz controls are here only
        if (!quizIntro || !startQuizButton || !quizForm || !quizTimer || !quizResults) return;

        const timeLimit = 10 * 60; // Seconds
        let timeLeft = timeLimit;
        let quizFinished = false;
        let timer;

        // Ignores whitespace and case when comparing answers for the short-answer questions
        const normalize = value => String(value ?? '').trim().toLowerCase();
        quizForm.querySelectorAll('textarea[required]').forEach(field => {
            const message = `Please fill out the field for Question ${field.name.slice(1)}.`;
            const updateValidity = () => {
                field.setCustomValidity(field.value.trim() ? '' : message);
            };
            field.addEventListener('input', updateValidity);
            updateValidity();
        });

        function requireChoice(selector, messageFor) {
            // Requires a selection for each question for the radio and checkbox questions. A custom validation message is called for each unanswered question depending on question number
            const groups = new Map();
            quizForm.querySelectorAll(selector).forEach(input => {
                const group = groups.get(input.name) ?? [];
                group.push(input);
                groups.set(input.name, group);
            });

            groups.forEach((inputs, question) => {
                const updateValidity = () => {
                    inputs.forEach(input => input.setCustomValidity(''));
                    if (!inputs.some(input => input.checked)) {
                        // The first unanswered input in the group (radio or checkboxes) is used to show the custom validation message
                        inputs[0].setCustomValidity(messageFor(question.slice(1)));
                    }
                };
                inputs.forEach(input => input.addEventListener('change', updateValidity));
                updateValidity();
            });
        }

        requireChoice('input[type="radio"][required][name]', number => `Please select one option for Question ${number}.`);
        requireChoice('input[type="checkbox"][name]', number => `Please select at least one option for Question ${number}.`);

        // The timer shows minutes and seconds, with seconds displaying two digits. It continues until quiz is submitted or until the timer stops (and then the quiz is automatically submitted). The timer continues regardless of whether the site is in the background or foreground
        function showTime() {
            const minutes = Math.floor(timeLeft / 60);
            const seconds = String(timeLeft % 60).padStart(2, '0');
            quizTimer.textContent = `Time remaining: ${minutes}:${seconds}`;
        }

        function finishQuiz(timeExpired) {
            if (quizFinished) return;
            quizFinished = true;
            clearInterval(timer);
            quizForm.hidden = true;
            quizTimer.hidden = true;

            const formData = new FormData(quizForm);
            let score = 0;

            // Q1 and Q2 are the short-answer questions, whereas the other questions are radio or checkbox
            const correctAnswers = {
                q1: ["An AI tool that can assist developers", "AI development tool", "AI programming tool", "AI code assistant", "AI code generator", "AI code editor"],
                q2: ["github", "openai", "github and openai", "openai and github", "github & openai", "openai & github", "github + openai", "openai + github", "github/openai", "openai/github", "github, openai", "openai, github", "github; openai", "openai; github"],
                q3: "c",
                q4: "d",
                q5: "b",
                q6: ["a", "d"],
                q7: ["b", "d"],
                q8: ["e"],
                q9: ["a", "b", "c", "d"],
                q10: ["a"]
            };

            const checkboxQuestions = new Set(["q6", "q7", "q8", "q9", "q10"]);
            const partialCreditQuestions = new Set(["q6", "q7", "q9"]);
            const shortAnswerQuestions = new Set(["q1", "q2"]);
            // The short-answer questions have multiple potential answers unlike the other questions where only one answer or group of answers is correct
            const shortAnswerAlternatives = {
                q1: correctAnswers.q1,
                q2: [
                    "GitHub",
                    "OpenAI",
                    "GitHub and OpenAI",
                    "OpenAI and GitHub",
                    "GitHub & OpenAI",
                    "OpenAI & GitHub",
                    "GitHub + OpenAI",
                    "OpenAI + GitHub",
                    "GitHub/OpenAI",
                    "OpenAI/GitHub",
                    "GitHub, OpenAI",
                    "OpenAI, GitHub",
                    "GitHub; OpenAI",
                    "OpenAI; GitHub"
                ]
            };
            const answerReview = [];

            function getOptionLabel(question, value) {
                // Returns label text for a question or question value. Used to display user's answer and correct answer for the quiz feedback
                const input = Array.from(quizForm.querySelectorAll('input')).find(
                    option => option.name === question && option.value === value
                );
                return input?.labels?.[0]?.textContent.trim() || value;
            }

            for (const [question, answer] of Object.entries(correctAnswers)) {
                let isCorrect;
                let pointsAwarded;
                const pointsPossible = partialCreditQuestions.has(question) ? answer.length : 1;
                let selectedValues = [];

                if (checkboxQuestions.has(question)) {
                    selectedValues = formData.getAll(question);
                    const selected = selectedValues.map(normalize);
                    if (partialCreditQuestions.has(question)) {
                        // Questions 6, 7, and 9 award one point for every correct choice and subtract one point for every incorrect choice
                        const correctOptions = new Set(answer.map(normalize));
                        const correctSelectionCount = answer.filter(value => selected.includes(normalize(value))).length;
                        const incorrectSelectionCount = selected.filter(value => !correctOptions.has(value)).length;
                        // Stops at zero so that negative scores cannot happen. Minimum score is 0 for each question
                        pointsAwarded = Math.max(0, correctSelectionCount - incorrectSelectionCount);
                        // Full credit requires no incorrect answers to be selected, even when all correct answers are selected
                        isCorrect = correctSelectionCount === pointsPossible && incorrectSelectionCount === 0;
                    } else {
                        // Full credit works the same way for these questions; no incorrect answers can be selected
                        isCorrect = selected.length === answer.length &&
                            answer.every(value => selected.includes(normalize(value)));
                        pointsAwarded = isCorrect ? 1 : 0;
                    }
                } else if (Array.isArray(answer)) {
                    const response = normalize(formData.get(question));
                    selectedValues = response ? [String(formData.get(question))] : [];
                    isCorrect = Boolean(response && answer.map(normalize).includes(response));
                    pointsAwarded = isCorrect ? 1 : 0;
                } else {
                    selectedValues = formData.get(question) === null ? [] : [String(formData.get(question))];
                    isCorrect = normalize(formData.get(question)) === normalize(answer);
                    pointsAwarded = isCorrect ? 1 : 0;
                }

                score += pointsAwarded;

                const correctValues = Array.isArray(answer) ? answer : [answer];
                const usesAnswerList = partialCreditQuestions.has(question);
                const correctAnswersAsList = usesAnswerList || shortAnswerQuestions.has(question);
                const responseValues = selectedValues.map(value => getOptionLabel(question, value));
                const responseText = shortAnswerQuestions.has(question)
                    ? selectedValues[0]?.trim() || "No answer provided."
                    : responseValues.length
                        ? responseValues.join("; ")
                        : "No answer selected.";
                const displayedCorrectValues = shortAnswerQuestions.has(question)
                    ? shortAnswerAlternatives[question]
                    : correctValues.map(value => getOptionLabel(question, value));
                const correctText = displayedCorrectValues.join("; ");

                answerReview.push({
                    questionNumber: question.slice(1),
                    status: isCorrect ? "Correct" : pointsAwarded > 0 ? "Partial credit" : "Incorrect",
                    pointsAwarded,
                    pointsPossible,
                    usesAnswerList,
                    correctAnswersAsList,
                    correctAnswerLabel: shortAnswerQuestions.has(question)
                        ? "All potential correct answers"
                        : usesAnswerList
                            ? "Correct answers"
                            : "Correct answer",
                    responseValues,
                    correctValues: correctAnswersAsList
                        ? displayedCorrectValues
                        : [],
                    responseText,
                    correctText
                });
            }

            const totalPoints = Object.entries(correctAnswers).reduce(
                (total, [question, answer]) => total + (partialCreditQuestions.has(question) ? answer.length : 1),
                0
            );
            const percentage = Math.round(score / totalPoints * 100);
            const passed = score / totalPoints >= 0.7;
            const elapsed = timeLimit - timeLeft;
            const elapsedMinutes = Math.floor(elapsed / 60);
            const elapsedSeconds = String(elapsed % 60).padStart(2, '0');
            const remainingMinutes = Math.floor(timeLeft / 60);
            const remainingSeconds = String(timeLeft % 60).padStart(2, '0');

            quizResults.className = passed ? 'quiz-result-pass' : 'quiz-result-fail';
            quizResults.replaceChildren();

            const resultHeading = document.createElement('h2');
            resultHeading.textContent = passed ? 'Passed!' : 'Failed';

            const scoreSummary = document.createElement('p');
            scoreSummary.textContent = `You got ${score} out of ${totalPoints} points (${percentage}%).`;

            const remainingTimeSummary = document.createElement('p');
            remainingTimeSummary.textContent = `Time remaining: ${remainingMinutes}:${remainingSeconds}`;

            const timeSummary = document.createElement('p');
            timeSummary.textContent = `Time spent: ${elapsedMinutes}:${elapsedSeconds}${timeExpired ? ' (time limit reached)' : ''}`;

            const reviewDivider = document.createElement('hr');
            reviewDivider.className = 'quiz-review-divider';
            reviewDivider.setAttribute('aria-hidden', 'true');

            const reviewHeading = document.createElement('h3');
            reviewHeading.textContent = 'Answer review';

            const reviewList = document.createElement('div');
            reviewList.className = 'quiz-answer-review';

            for (const result of answerReview) {
                const reviewItem = document.createElement('article');
                const statusClass = result.status === "Correct"
                    ? "is-correct"
                    : result.status === "Partial credit"
                        ? "is-partial"
                        : "is-incorrect";
                reviewItem.className = `quiz-review-item ${statusClass}`;

                const questionHeading = document.createElement('h4');
                const pointLabel = result.pointsPossible === 1 ? "point" : "points";
                questionHeading.textContent = `Question ${result.questionNumber}: ${result.status} (${result.pointsAwarded}/${result.pointsPossible} ${pointLabel})`;

                function createReviewField(labelText, text, listItems, useList) {
                    // Depending on question type, user's answer and correct answer are displayed either as a list or as a paragraph
                    const field = document.createElement('div');
                    const label = document.createElement('strong');
                    label.textContent = `${labelText}:`;

                    if (useList) {
                        const fieldLabel = document.createElement('p');
                        fieldLabel.append(label);
                        const list = document.createElement('ul');
                        for (const itemText of listItems) {
                            const item = document.createElement('li');
                            item.textContent = itemText;
                            list.append(item);
                        }
                        if (labelText === "Your response" && !listItems.length) {
                            const item = document.createElement('li');
                            item.textContent = "No answer selected.";
                            list.append(item);
                        }
                        field.append(fieldLabel, list);
                    } else {
                        const paragraph = document.createElement('p');
                        paragraph.append(label, document.createTextNode(` ${text}`));
                        field.append(paragraph);
                    }
                    return field;
                }

                const response = createReviewField(
                    "Your response",
                    result.responseText,
                    result.responseValues,
                    result.usesAnswerList
                );
                const correctAnswer = createReviewField(
                    result.correctAnswerLabel,
                    result.correctText,
                    result.correctValues,
                    result.correctAnswersAsList
                );

                reviewItem.append(questionHeading, response, correctAnswer);
                reviewList.append(reviewItem);
            }

            const retakeButton = document.createElement('button');
            retakeButton.type = 'button';
            retakeButton.textContent = 'Retake Quiz';

            quizResults.append(resultHeading, scoreSummary, remainingTimeSummary, timeSummary, reviewDivider, reviewHeading, reviewList, retakeButton);

            retakeButton.addEventListener('click', () => {
                location.reload();
            });
        }

        startQuizButton.addEventListener('click', () => {
            quizIntro.hidden = true;
            quizForm.hidden = false;
            showTime();
            quizTimer.hidden = false;
            timer = setInterval(() => {
                // Stops at 0 so that the timer cannot go negative. Quiz is automatically submitted when timer reaches 0
                timeLeft = Math.max(0, timeLeft - 1);
                showTime();
                if (timeLeft === 0) finishQuiz(true);
            }, 1000);
        }, { once: true });

        quizForm.addEventListener('submit', event => {
            // Same-page feedback/results for the quiz
            event.preventDefault();
            finishQuiz(false);
        });
    }

    loadNavbar();
    initQuiz();
})();