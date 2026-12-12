// Общая инициализация Firebase для Guessr и Sudoku.
const firebaseConfig = {
    apiKey: "AIzaSyDMih8K0AvtNGGqmAya7l-znFqSqipgxKs",
    authDomain: "dateees.firebaseapp.com",
    projectId: "dateees",
    storageBucket: "dateees.firebasestorage.app",
    messagingSenderId: "772464493540",
    appId: "1:772464493540:web:ac95eac6b14c4dc919bdf1"
};

if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

window.db = firebase.firestore();
