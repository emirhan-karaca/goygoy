package dev.goygoy.app;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Test;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import static org.junit.Assert.*;

/** Exercise the installed WebView with a synthetic linked-device export, without logging in. */
public class LinkedStoryTest {
    private final Instrumentation runner = InstrumentationRegistry.getInstrumentation();
    private WebView view;

    private WebView findWebView(View root) {
        if (root instanceof WebView) return (WebView) root;
        if (root instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) root;
            for (int i = 0; i < group.getChildCount(); i++) {
                WebView web = findWebView(group.getChildAt(i));
                if (web != null) return web;
            }
        }
        return null;
    }

    private String js(String expression) throws Exception {
        CompletableFuture<String> result = new CompletableFuture<>();
        runner.runOnMainSync(() -> view.evaluateJavascript(expression, result::complete));
        return result.get(5, TimeUnit.SECONDS);
    }

    private void waitFor(String expression) throws Exception {
        long end = SystemClock.elapsedRealtime() + 12000;
        do {
            if ("true".equals(js("Boolean(" + expression + ")"))) return;
            SystemClock.sleep(100);
        } while (SystemClock.elapsedRealtime() < end);
        fail(expression + " did not become true: " + js("document.body.innerText.slice(-300)"));
    }

    @Test public void stickerAndPersonalSignatureInWebView() throws Exception {
        Intent intent = new Intent(runner.getTargetContext(), MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        Activity activity = runner.startActivitySync(intent);
        try {
            runner.runOnMainSync(() -> view = findWebView(activity.getWindow().getDecorView()));
            assertNotNull(view);
            waitFor("window.GoygoyBridge && window.GoygoyAndroid && document.readyState==='complete'");
            js("""
               (async () => {
                 const line=(name,body)=>'[2026-03-12, 14:00:00] '+name+': '+body;
                 const id='sticker:test';
                 const stats=Goygoy.parseMessages([
                   {line:line('Deniz','<Çıkartma>'),media:{kind:'sticker',id,hasCaption:false}},
                   line('Deniz','kahve kiraz kiraz'),
                   {line:line('Deniz','iletilen iletilen'), authored:false},
                   line('Ece','kahve kahve yabancı yabancı')
                 ]);
                 const canvas=document.createElement('canvas');
                 canvas.width=64; canvas.height=48;
                 canvas.getContext('2d').fillRect(0,0,64,48);
                 const webp=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp'));
                 GoygoyBridge.resolveReaction=async key=>key===id?webp:null;
                 await GoygoyBridge.ingestChats({chats:[{jid:'test',label:'Ece',stats,isGroup:false}],
                   from:'2026-03-01',to:'2026-03-31',preferredSender:'Deniz',replace:true});
                 document.querySelector('#analyze').click();
               })()
               """);
            waitFor("document.querySelector('#live .card')");
            js("document.querySelector('#timeline button[title=\"İmza kelimelerin\"]').click()");
            waitFor("document.querySelector('#live .sig-hero bdi')?.textContent==='kiraz'");
            assertEquals("false", js("/iletilen|yabancı|kahve/.test(document.querySelector('#live').innerText)"));
            js("document.querySelector('#timeline button[title=\"Medya ve GIF’ler\"]').click()");
            waitFor("document.querySelector('#live .reaction-full:not(.loading)')?.naturalWidth===64");
            assertEquals("\"Favori çıkartma\"", js("document.querySelector('#live .title').textContent"));
            js("document.querySelector('#mask').click()");
            waitFor("!document.querySelector('#live .reaction-stage img')");
        } finally {
            runner.runOnMainSync(activity::finish);
        }
    }
}