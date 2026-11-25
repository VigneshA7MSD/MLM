import { esc } from "../ui.js";
export const pageHead = (title, desc = "", actions = "") => `<div class="page-head"><div><h2>${esc(title)}</h2>${desc ? `<p>${esc(desc)}</p>` : ""}</div><div class="actions">${actions}</div></div>`;
export const CATEGORIES = ["Fiction", "Non-fiction", "Science", "Mathematics", "History", "Geography", "Biography", "Poetry", "Adventure", "Reference", "Comics", "Religion", "Languages", "Art", "Sports", "Other"];
export const LANGUAGES = ["English", "Hindi", "Telugu", "Tamil", "Kannada", "Malayalam", "Marathi", "Bengali", "Gujarati", "Urdu", "Sanskrit", "Other"];
export const PAYMENT_METHODS = ["Cash", "UPI", "Bank transfer", "Cheque", "Other"];
export const ACTIVITIES = ["Silent Reading", "Read Aloud", "Book Discussion", "Storytelling", "Book Talk", "Library Visit", "Other"];
