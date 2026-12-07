<script setup>
import { ref } from "vue";
import Counter from "./Counter.vue";
const nom = new URLSearchParams(location.search).get("nom");
const articles = ref([{ slug: "bonjour", titre: "Bonjour LUX" }, { slug: "signaux", titre: "Comprendre les signaux" }]);
</script>
<template>
  <header><strong>LUX</strong><nav><a href="/">Accueil</a> · <a href="/blog/bonjour">Blog</a></nav></header>
  <main>
    <h1>Bienvenue{{ nom ? `, ${nom}` : "" }} !</h1>
    <p>Cette page est rendue dans le navigateur.</p>
    <section class="carte"><h2>Compteur</h2><Counter :start="3" /></section>
    <section class="carte"><h2>Articles</h2><ul><li v-for="a in articles" :key="a.slug"><a :href="`/blog/${a.slug}`">{{ a.titre }}</a></li></ul></section>
  </main>
  <footer>Propulsé par LUX — TOUFATECH</footer>
</template>
