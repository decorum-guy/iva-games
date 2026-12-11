"""Exercise the shipped lesson in a stock WebKitGTK browser on an isolated X display."""
import json
import os
import subprocess
import time
import urllib.request

import gi

gi.require_version('Gdk', '3.0')
gi.require_version('Gtk', '3.0')
gi.require_version('WebKit2', '4.1')
from gi.repository import Gdk, GLib, Gtk, WebKit2

ORIGIN = 'http://127.0.0.1:5274'


def until(check, description, timeout=12):
    deadline = time.monotonic() + timeout
    context = GLib.MainContext.default()
    while time.monotonic() < deadline:
        while context.pending():
            context.iteration(False)
        result = check()
        if result:
            return result
        time.sleep(0.01)
    raise AssertionError(description)


def observe(view, expression):
    completed = []

    def done(source, result):
        try:
            value = source.evaluate_javascript_finish(result)
            completed.append((True, json.loads(value.to_string())))
        except Exception as error:
            completed.append((False, error))

    view.evaluate_javascript('JSON.stringify(' + expression + ')', -1, None, None, None, done)
    until(lambda: completed, 'WebKit did not answer an observation', 6)
    ok, value = completed[0]
    if not ok:
        raise value
    return value


def xinput(*arguments):
    subprocess.run(['xdotool', *map(str, arguments)], check=True, timeout=3)


def main():
    if not os.environ.get('FORPOST_FOCUS_XVFB') or not os.environ.get('DISPLAY'):
        raise RuntimeError('Run this browser in its own Xvfb display')
    with urllib.request.urlopen(ORIGIN + '/api/realtime/v1/health', timeout=5) as response:
        revision = json.load(response)['buildRevision']
    context = WebKit2.WebContext.new_ephemeral()
    context.set_preferred_languages(['ru-RU', 'ru'])
    game = WebKit2.WebView.new_with_context(context)
    # Exercise the supported Canvas renderer in the software-only Xvfb display.
    game.get_settings().set_enable_webgl(False)
    other = WebKit2.WebView.new_with_context(context)
    notebook = Gtk.Notebook()
    notebook.append_page(game, Gtk.Label(label='Forpost'))
    notebook.append_page(other, Gtk.Label(label='Other tab'))
    window = Gtk.Window(title='Forpost QA browser')
    window.set_default_size(1440, 900)
    window.add(notebook)

    def switch_tab(_, event):
        if event.keyval != Gdk.KEY_F6:
            return False
        selected = 1 - notebook.get_current_page()
        notebook.set_current_page(selected)
        notebook.get_nth_page(selected).grab_focus()
        return True

    window.connect('key-press-event', switch_tab)
    window.show_all()
    window.present()
    game.grab_focus()
    game.load_uri(ORIGIN + '/play/forpost/')
    other.load_html('<title>Other tab</title><p>Other tab</p>', None)

    def element_point(expression, x_fraction=0.5, y_fraction=0.5):
        rect = observe(game, "(() => {const e=(" + expression + "); if (!e || !e.getClientRects().length || e.disabled) return null;const r=e.getBoundingClientRect(); const hit=document.elementFromPoint(r.x+r.width*0.5,r.y+r.height*0.5);if(!e.contains(hit)) return null;return [r.x,r.y,r.width,r.height]})()")
        if not rect:
            return None
        x, y = game.translate_coordinates(window, round(rect[0] + rect[2] * x_fraction), round(rect[1] + rect[3] * y_fraction))
        _, wx, wy = window.get_window().get_origin()
        return x + wx, y + wy

    def click(expression):
        point = until(lambda: element_point(expression), 'Visible control missing: ' + expression)
        xinput('mousemove', *point, 'click', '1')

    try:
        until(lambda: observe(game, "document.querySelector('[data-build]')?.getAttribute('data-build') ?? null") == revision, 'Game revision mismatch')
        click("document.querySelector('.fp-tutorial-entry')")
        click("document.querySelector('.fp-lesson-list button')")
        until(lambda: observe(game, "!!document.querySelector('.fp-lesson') && document.querySelector('.fp-ammo strong')?.textContent === '24/24'"), 'Live lesson did not start')
        until(lambda: observe(game, 'document.hasFocus() && !document.hidden'), 'Lesson was not focused at the start')
        ammo = "document.querySelector('.fp-ammo strong')?.textContent ?? null"
        xinput('mousemove', *element_point("document.querySelector('.fp-stage')", 0.7), 'mousedown', '1')
        until(lambda: observe(game, ammo) not in (None, '24/24', '0/24'), 'Held native mouse input did not fire')
        xinput('key', 'F6')
        until(lambda: notebook.get_current_page() == 1 and observe(game, 'document.hidden || !document.hasFocus()'), 'Switching native tabs did not hide or unfocus the game')
        loss = observe(game, '({hidden:document.hidden,focused:document.hasFocus()})')
        until(lambda: observe(other, 'document.hasFocus() && !document.hidden'), 'Second tab did not receive focus')
        end = time.monotonic() + 0.5
        until(lambda: time.monotonic() >= end, 'Time did not advance')
        xinput('key', 'F6')
        until(lambda: notebook.get_current_page() == 0 and observe(game, 'document.hasFocus() && !document.hidden'), 'Lesson failed to regain focus')
        released = observe(game, ammo)
        if released in (None, '24/24', '0/24'):
            raise AssertionError('Cannot prove release with an empty or unused magazine')
        end = time.monotonic() + 0.85
        while time.monotonic() < end:
            if observe(game, ammo) != released:
                raise AssertionError('Old held input fired again after returning')
            time.sleep(0.03)
        print(json.dumps({'engine': 'WebKitGTK', 'version': '.'.join(map(str, (WebKit2.get_major_version(), WebKit2.get_minor_version(), WebKit2.get_micro_version()))), 'build': revision, 'nativeTabSwitch': loss, 'stableMagazine': released}))
    except AssertionError:
        print(json.dumps({'visible': observe(game, 'document.body.innerText.slice(0, 1000)')}, ensure_ascii=False), flush=True)
        raise
    finally:
        xinput('mouseup', '1')
        window.destroy()


if __name__ == '__main__':
    main()
