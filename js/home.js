const IMAGE_BASE = "https://image.tmdb.org/t/p/w500";
const BACKDROP_BASE = "https://image.tmdb.org/t/p/original";

const movieSearch = document.getElementById("movieSearch");
const suggestions = document.getElementById("suggestions");
const resultsGrid = document.getElementById("resultsGrid");
const trendingGrid = document.getElementById("trendingGrid");
const emptyState = document.getElementById("emptyState");
const resultsTitle = document.getElementById("resultsTitle");
const trendingLoader = document.getElementById("trendingLoader");
const refreshTrending = document.getElementById("refreshTrending");
const clearSearch = document.getElementById("clearSearch");
const randomMovieBtn = document.getElementById("randomMovieBtn");

const movieModal = document.getElementById("movieModal");
const modalBody = document.getElementById("modalBody");
const modalClose = document.getElementById("modalClose");
const modalOverlay = document.getElementById("modalOverlay");

let debounceTimer;
let currentTrendingMovies = [];

document.addEventListener("DOMContentLoaded", () => {
  loadTrendingMovies();
});

movieSearch.addEventListener("input", () => {
  const query = movieSearch.value.trim();

  clearTimeout(debounceTimer);

  if (query.length < 2) {
    suggestions.style.display = "none";
    resultsGrid.innerHTML = "";
    emptyState.style.display = "block";
    resultsTitle.textContent = "Start typing to search movies";
    return;
  }

  debounceTimer = setTimeout(() => {
    searchMovies(query);
  }, 450);
});

clearSearch.addEventListener("click", () => {
  movieSearch.value = "";
  suggestions.style.display = "none";
  resultsGrid.innerHTML = "";
  emptyState.style.display = "block";
  resultsTitle.textContent = "Start typing to search movies";
  movieSearch.focus();
});

refreshTrending.addEventListener("click", loadTrendingMovies);

randomMovieBtn.addEventListener("click", () => {
  if (!currentTrendingMovies.length) return;

  const randomIndex = Math.floor(Math.random() * currentTrendingMovies.length);
  openMovieDetails(currentTrendingMovies[randomIndex].id);
});

modalClose.addEventListener("click", closeModal);
modalOverlay.addEventListener("click", closeModal);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeModal();
  }
});

async function tmdbFetch(endpoint, params = {}) {
  const url = new URL("https://cinescopeapi.netlify.app/.netlify/functions/tmdb", window.location.origin);

  url.searchParams.set("endpoint", endpoint);

  Object.keys(params).forEach((key) => {
    if (params[key] !== undefined && params[key] !== null && params[key] !== "") {
      url.searchParams.set(key, params[key]);
    }
  });

  const response = await fetch(url.toString());
  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.status_message ||
      data.error ||
      data.message ||
      "Failed to fetch movie data"
    );
  }

  return data;
}

async function loadTrendingMovies() {
  try {
    trendingLoader.style.display = "flex";
    trendingGrid.innerHTML = "";

    const data = await tmdbFetch("trending/movie/week");

    currentTrendingMovies = data.results || [];

    renderMovies(currentTrendingMovies.slice(0, 10), trendingGrid);
  } catch (error) {
    trendingGrid.innerHTML = createErrorMessage(error.message);
  } finally {
    trendingLoader.style.display = "none";
  }
}

async function searchMovies(query) {
  try {
    const data = await tmdbFetch("search/movie", {
      query,
      include_adult: "false",
      page: "1",
    });

    const movies = data.results || [];

    renderSuggestions(movies.slice(0, 6));
    renderSearchResults(movies, query);
  } catch (error) {
    suggestions.style.display = "none";
    resultsGrid.innerHTML = createErrorMessage(error.message);
  }
}

function renderSuggestions(movies) {
  if (!movies.length) {
    suggestions.style.display = "none";
    return;
  }

  suggestions.innerHTML = movies.map((movie) => {
    const poster = getPoster(movie.poster_path);
    const year = getYear(movie.release_date);

    return `
      <div class="suggestion-item" onclick="selectSuggestion(${movie.id})">
        <img src="${poster}" alt="${escapeHtml(movie.title)} poster" loading="lazy">
        <div>
          <h4>${escapeHtml(movie.title)}</h4>
          <p>${year} • ⭐ ${formatRating(movie.vote_average)}</p>
        </div>
      </div>
    `;
  }).join("");

  suggestions.style.display = "block";
}

function renderSearchResults(movies, query) {
  resultsTitle.textContent = movies.length
    ? `Results for "${query}"`
    : `No results found for "${query}"`;

  if (!movies.length) {
    resultsGrid.innerHTML = "";
    emptyState.style.display = "block";
    emptyState.innerHTML = `
      <i class="fa-solid fa-face-sad-tear"></i>
      <h3>No movies found</h3>
      <p>Try searching with another movie name.</p>
    `;
    return;
  }

  emptyState.style.display = "none";
  renderMovies(movies.slice(0, 20), resultsGrid);
}

function renderMovies(movies, container) {
  container.innerHTML = movies.map((movie) => {
    const poster = getPoster(movie.poster_path);
    const year = getYear(movie.release_date);
    const rating = formatRating(movie.vote_average);

    return `
      <article class="movie-card" onclick="openMovieDetails(${movie.id})">
        <span class="badge">
          <i class="fa-solid fa-star"></i>
          ${rating}
        </span>

        <img
          class="movie-poster"
          src="${poster}"
          alt="${escapeHtml(movie.title)} poster"
          loading="lazy"
        >

        <div class="movie-info">
          <h3>${escapeHtml(movie.title)}</h3>

          <div class="movie-meta">
            <span>${year}</span>
            <span class="rating">
              <i class="fa-solid fa-star"></i>
              ${rating}
            </span>
          </div>
        </div>
      </article>
    `;
  }).join("");
}

async function selectSuggestion(movieId) {
  suggestions.style.display = "none";
  await openMovieDetails(movieId);
}

async function openMovieDetails(movieId) {
  try {
    modalBody.innerHTML = `
      <div class="loader" style="display:flex;">
        <span></span>
        Loading movie details...
      </div>
    `;

    movieModal.classList.add("active");
    document.body.style.overflow = "hidden";

    const movie = await tmdbFetch(`movie/${movieId}`, {
      append_to_response: "credits,videos",
    });

    renderMovieDetails(movie);
  } catch (error) {
    modalBody.innerHTML = createErrorMessage(error.message);
  }
}

function renderMovieDetails(movie) {
  const poster = getPoster(movie.poster_path);
  const backdrop = movie.backdrop_path
    ? `${BACKDROP_BASE}${movie.backdrop_path}`
    : "";

  const genres = movie.genres?.map((genre) => genre.name).join(", ") || "N/A";
  const cast = movie.credits?.cast?.slice(0, 5).map((person) => person.name).join(", ") || "N/A";
  const director = movie.credits?.crew?.find((person) => person.job === "Director")?.name || "N/A";
  const trailer = movie.videos?.results?.find((video) => {
    return video.site === "YouTube" && video.type === "Trailer";
  });

  modalBody.innerHTML = `
    <div
      class="movie-detail"
      style="${backdrop ? `background: linear-gradient(90deg, #0c0f1f 35%, rgba(12,15,31,0.82)), url('${backdrop}') center/cover;` : ""}"
    >
      <div>
        <img
          class="detail-poster"
          src="${poster}"
          alt="${escapeHtml(movie.title)} poster"
        >
      </div>

      <div class="detail-content">
        <h2>${escapeHtml(movie.title)}</h2>

        <div class="detail-tags">
          <span><i class="fa-solid fa-calendar"></i> ${getYear(movie.release_date)}</span>
          <span><i class="fa-solid fa-star"></i> ${formatRating(movie.vote_average)}</span>
          <span><i class="fa-solid fa-clock"></i> ${movie.runtime || "N/A"} min</span>
        </div>

        <p>${escapeHtml(movie.overview || "No overview available.")}</p>

        <div class="detail-tags">
          <span>${escapeHtml(genres)}</span>
        </div>

        <p><strong>Director:</strong> ${escapeHtml(director)}</p>
        <p><strong>Top Cast:</strong> ${escapeHtml(cast)}</p>

        <div class="detail-stats">
          <div>
            <strong>${formatRating(movie.vote_average)}</strong>
            <span>TMDb Rating</span>
          </div>

          <div>
            <strong>${movie.vote_count?.toLocaleString() || "N/A"}</strong>
            <span>Votes</span>
          </div>

          <div>
            <strong>${movie.status || "N/A"}</strong>
            <span>Status</span>
          </div>
        </div>

        ${
          trailer
            ? `
              <div class="hero-actions">
                <a
                  class="primary-btn"
                  href="https://www.youtube.com/watch?v=${trailer.key}"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Watch Trailer
                  <i class="fa-brands fa-youtube"></i>
                </a>
              </div>
            `
            : ""
        }
      </div>
    </div>
  `;
}

function closeModal() {
  movieModal.classList.remove("active");
  document.body.style.overflow = "";
}

function getPoster(path) {
  if (!path) {
    return "https://placehold.co/500x750/111827/ffffff?text=No+Poster";
  }

  return `${IMAGE_BASE}${path}`;
}

function getYear(date) {
  if (!date) return "N/A";
  return new Date(date).getFullYear();
}

function formatRating(rating) {
  if (!rating && rating !== 0) return "N/A";
  return Number(rating).toFixed(1);
}

function createErrorMessage(message) {
  return `
    <div class="empty-state">
      <i class="fa-solid fa-triangle-exclamation"></i>
      <h3>Something went wrong</h3>
      <p>${escapeHtml(message)}</p>
    </div>
  `;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}