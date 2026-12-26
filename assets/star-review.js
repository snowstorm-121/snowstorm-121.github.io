(() => {
  const review = document.querySelector(".star-review");
  const stars = review.querySelectorAll("[data-star]");
  const answer = review.querySelector("details");

  function select(star) {
    for (const button of stars) button.setAttribute("aria-pressed", button === star);
    answer.open = false;
    review.querySelector("[data-question]").textContent = star.dataset.star;
    answer.querySelector("p").textContent = star.dataset.answer;
    answer.querySelector("a").href = star.dataset.source;
  }

  for (const star of stars) star.addEventListener("click", () => select(star));
  select(stars[0]);
  review.hidden = false;
})();
