let datetxt = "17 Dec";
let charArrDate = datetxt.split('');
let currentIndex = 0;
let currentIndexLetter = 0;
let currentIndexTitle = 0;
let timeDatetxt;
let date__of__birth = document.querySelector(".date__of__birth span");
let text__letter = document.querySelector(".text__letter p");
setTimeout(function () {
    timeDatetxt = setInterval(function () {
        if (currentIndex < charArrDate.length) {
            date__of__birth.textContent += charArrDate[currentIndex];
            currentIndex++;
        }
        else {
            let i = document.createElement("i");
            i.className = "fa-solid fa-star"
            document.querySelector(".date__of__birth").prepend(i)
            document.querySelector(".date__of__birth").appendChild(i.cloneNode(true))
            clearInterval(timeDatetxt)
        }
    }, 100)
}, 12000)

document.getElementById("btn__letter").addEventListener("click", function () {
<<<<<<< HEAD
    window.navigateWithTransition("Book.html");
=======
    window.location.href = "Book.html";
>>>>>>> 15bb5960a5a65c5ceb78fa0e324f311dc6ff83c5
});
