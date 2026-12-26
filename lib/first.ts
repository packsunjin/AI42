// 페이지 머리(<head>)에서 화면이 그려지기 전에 먼저 도는 짧은 글 (app/layout.tsx).
// "use client" 파일에 두면 안 된다: 서버가 글 대신 "그 파일을 받아서 읽어라"는 표시만 보내서,
// JS가 조금 늦게 오면 React가 <head>를 다시 그리다 맞출 자리를 잃고 화면 전체를 처음부터 다시 그린다.

/** 이 탭에서 느린 기기로 본 적이 있으면 꾸밈 움직임을 꺼 둔다 (components/Calm.tsx) */
export const CALM_FIRST = `try{if(sessionStorage.getItem("geuljari-calm")||navigator.deviceMemory<=2||(navigator.connection||{}).saveData)document.documentElement.classList.add("calm","still")}catch(e){}`;

/**
 * 화면이 준비되기 전에 누른 폼은 잠깐 붙잡았다가, 준비되면 다시 누른다 (components/Ready.tsx).
 * 그냥 두면 브라우저가 직접 보내서 페이지를 통째로 다시 받고, "비밀번호가 틀렸어요" 같은 글이 사라진다.
 * 채팅처럼 JS로만 보내는 폼은 페이지가 다시 열리며 쓴 글이 날아간다. 주소로 가는 폼(찾기)은 그대로 보낸다.
 * 다시 누를 때는 단추를 누르므로 "지울까요?" 같은 확인도 뜬다.
 * 끝내 준비되지 않으면 (JS를 못 받음) 10초 뒤 브라우저가 직접 보낸다. JS를 꺼 둔 브라우저에서는 이 글이 안 돌아서 그대로 보내진다.
 * 준비되기 전에 글을 친 칸도 적어 둔다 (Ready.tsx가 React에 알려 준다).
 */
export const HOLD_SUBMIT = `(function(){
var held=null,typed=new Set();
document.addEventListener("input",function(e){if(!window.__ready)typed.add(e.target)},true);
document.addEventListener("submit",function(e){
var f=e.target,a=f&&f.getAttribute("action");
if(window.__ready||window.__direct||!f||f.method!=="post"&&a!==null&&a.indexOf("javascript:")!==0)return;
e.preventDefault();
var b=e.submitter||f.querySelector("button[type=submit],button:not([type])");
held={f:[].indexOf.call(document.forms,f),b:b?[].indexOf.call(f.elements,b):-1};
if(b)b.setAttribute("aria-busy","true");
setTimeout(function(){var x=window.__held&&window.__held();if(!x)return;window.__direct=1;x.f.requestSubmit(x.b||undefined)},10000);
},true);
window.__typed=function(){var a=[];typed.forEach(function(x){if(x.isConnected)a.push(x)});typed.clear();return a};
window.__held=function(){var x=held,f;held=null;if(!x||!(f=document.forms[x.f]))return null;var b=f.elements[x.b]||null;if(b)b.removeAttribute("aria-busy");return{f:f,b:b}};
})()`;
