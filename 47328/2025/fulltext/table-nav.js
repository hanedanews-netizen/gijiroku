document.querySelector('nav').append(button('表・数値検索',tableSearch));
if(new URLSearchParams(location.search).get('view')==='tables')tableSearch();
