document.querySelector('nav').append(button('分類確認（前後3発言）',()=>{history.replaceState(null,'',location.pathname+'?view=context');contextReviewPage()}));
if(new URLSearchParams(location.search).get('view')==='context')contextReviewPage();
