import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';
import { ModalDialog } from 'resource:///org/gnome/shell/ui/modalDialog.js';

const WIDGETS_SCHEMA = 'org.gnome.shell.extensions.liquidglass-widgets';

function isSpanishLocale() {
    try {
        const names = GLib.get_language_names();
        for (const name of names) {
            if (name && name.toLowerCase().startsWith('es'))
                return true;
        }
    } catch (e) {}
    return false;
}

function isBlurMode() {
    try {
        const shellSettings = new Gio.Settings({ schema_id: 'org.gnome.shell' });
        const enabled = shellSettings.get_strv('enabled-extensions');
        return !enabled.includes('liquid-glass@thinkingcoding1231.gmail.com');
    } catch (e) {}
    return false;
}

function getWidgetsSettings() {
    try {
        const schemaSource = Gio.SettingsSchemaSource.get_default();
        if (schemaSource && schemaSource.lookup(WIDGETS_SCHEMA, true)) {
            return new Gio.Settings({ schema_id: WIDGETS_SCHEMA });
        }
    } catch (e) {
        console.warn(`[widgetGallery] Could not open schema ${WIDGETS_SCHEMA}: ${e}`);
    }
    return null;
}

export class WidgetGallery {
    constructor() {
        this._dialog = null;
        this._settings = getWidgetsSettings();
        this._settingsSignals = [];
        this._activeCategory = 'all';
        this._widgetCards = [];
        this._categoryButtons = new Map();
    }

    open() {
        if (!this._dialog) {
            this._buildDialog();
        }
        this._syncButtonStates();
        this._dialog.open();
    }

    close() {
        if (this._dialog) {
            this._dialog.close();
        }
    }

    _buildDialog() {
        this._dialog = new ModalDialog({
            shellReactive: true,
            styleClass: 'mac-wg-dialog',
            destroyOnClose: false,
        });

        // macOS bottom floating sheet alignment
        if (this._dialog.dialogLayout) {
            this._dialog.dialogLayout.x_align = Clutter.ActorAlign.CENTER;
            this._dialog.dialogLayout.y_align = Clutter.ActorAlign.END;
            this._dialog.dialogLayout.margin_bottom = 60;
        }

        // Dismiss when clicking the backdrop outside the dialog box
        this._dialog.connect('event', (actor, event) => {
            if (event.type() === Clutter.EventType.BUTTON_PRESS) {
                if (!this._dialog.dialogLayout || !this._dialog.dialogLayout.is_mapped())
                    return Clutter.EVENT_PROPAGATE;
                const [stageX, stageY] = event.get_coords();
                const [ok, dlgX, dlgY] = this._dialog.dialogLayout.transform_stage_point(stageX, stageY);
                const [dlgW, dlgH] = this._dialog.dialogLayout.get_size();
                if (ok && dlgW > 50 && dlgH > 50) {
                    if (dlgX < 0 || dlgX > dlgW || dlgY < 0 || dlgY > dlgH) {
                        this.close();
                        return Clutter.EVENT_STOP;
                    }
                }
            }
            return Clutter.EVENT_PROPAGATE;
        });

        // Content Layout Dimensions
        this._dialog.contentLayout.style_class = 'mac-wg-content-layout';
        this._dialog.contentLayout.width = 820;
        this._dialog.contentLayout.height = 490;

        // Main Body Box (Horizontal: Sidebar + Content)
        const bodyBox = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'mac-wg-body',
            x_expand: true,
            y_expand: true,
        });

        // 1. Sidebar (Categories)
        const sidebar = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'mac-wg-sidebar',
            width: 200,
            y_expand: true,
        });

        const sidebarHeader = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'mac-wg-sidebar-header',
        });
        const wgIcon = new St.Icon({
            icon_name: 'view-app-grid-symbolic',
            style_class: 'mac-wg-title-icon',
            icon_size: 18,
        });
        const wgTitle = new St.Label({
            text: 'Widgets',
            style_class: 'mac-wg-sidebar-title',
            y_align: Clutter.ActorAlign.CENTER,
        });
        sidebarHeader.add_child(wgIcon);
        sidebarHeader.add_child(wgTitle);
        sidebar.add_child(sidebarHeader);

        const es = isSpanishLocale();

        const categories = [
            { id: 'all', label: es ? 'Todos los widgets' : 'All Widgets', icon: 'view-grid-symbolic' },
            { id: 'clock', label: es ? 'Reloj' : 'Clock', icon: 'preferences-system-time-symbolic' },
            { id: 'calendar', label: es ? 'Calendario' : 'Calendar', icon: 'x-office-calendar-symbolic' },
            { id: 'weather', label: es ? 'Tiempo' : 'Weather', icon: 'weather-clear-symbolic' },
            { id: 'music', label: es ? 'Música' : 'Music', icon: 'audio-x-generic-symbolic' },
            { id: 'timer', label: es ? 'Temporizador' : 'Timer', icon: 'alarm-symbolic' },
        ];

        const catListBox = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'mac-wg-cat-list',
            y_expand: true,
        });

        this._categoryButtons.clear();
        for (const cat of categories) {
            const btn = new St.Button({
                style_class: cat.id === this._activeCategory ? 'mac-wg-cat-btn active' : 'mac-wg-cat-btn',
                can_focus: true,
                x_expand: true,
            });
            const btnBox = new St.BoxLayout({
                orientation: Clutter.Orientation.HORIZONTAL,
                style_class: 'mac-wg-cat-btn-box',
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
            });
            const cIcon = new St.Icon({
                icon_name: cat.icon,
                style_class: 'mac-wg-cat-icon',
                icon_size: 16,
            });
            const cLabel = new St.Label({
                text: cat.label,
                style_class: 'mac-wg-cat-label',
                y_align: Clutter.ActorAlign.CENTER,
            });
            btnBox.add_child(cIcon);
            btnBox.add_child(cLabel);
            btn.set_child(btnBox);

            btn.connect('clicked', () => {
                this._selectCategory(cat.id);
            });

            this._categoryButtons.set(cat.id, btn);
            catListBox.add_child(btn);
        }
        sidebar.add_child(catListBox);
        bodyBox.add_child(sidebar);

        // Separator
        const sep = new St.Widget({
            style_class: 'mac-wg-separator',
            width: 1,
            y_expand: true,
        });
        bodyBox.add_child(sep);

        // 2. Main Scrollable Content
        const contentScroll = new St.ScrollView({
            style_class: 'mac-wg-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            x_expand: true,
            y_expand: true,
        });

        const contentBox = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'mac-wg-grid',
            x_expand: true,
        });

        this._buildWidgetEntries(contentBox);
        contentScroll.set_child(contentBox);
        bodyBox.add_child(contentScroll);

        this._dialog.contentLayout.add_child(bodyBox);

        // 3. Footer Bar
        const footer = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'mac-wg-footer',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });

        const tipBox = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'mac-wg-footer-tip',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        const tipIcon = new St.Icon({
            icon_name: 'dialog-information-symbolic',
            style_class: 'mac-wg-tip-icon',
            icon_size: 14,
        });
        const tipLabel = new St.Label({
            text: es ? 'Haz clic en Añadir para colocar o quitar widgets del escritorio' : 'Click Add to place or remove widgets from the desktop',
            style_class: 'mac-wg-tip-label',
            y_align: Clutter.ActorAlign.CENTER,
        });
        tipBox.add_child(tipIcon);
        tipBox.add_child(tipLabel);
        footer.add_child(tipBox);

        // Done button (macOS accent blue)
        const doneBtn = new St.Button({
            label: es ? 'Listo' : 'Done',
            style_class: 'mac-wg-done-btn',
            can_focus: true,
            reactive: true,
        });
        doneBtn.connect('clicked', () => this.close());
        footer.add_child(doneBtn);

        this._dialog.contentLayout.add_child(footer);

        // Connect GSettings changes
        if (this._settings) {
            const sigId = this._settings.connect('changed', () => this._syncButtonStates());
            this._settingsSignals.push(sigId);
        }
    }

    _buildWidgetEntries(parentBox) {
        this._widgetCards = [];
        const es = isSpanishLocale();

        if (isBlurMode()) {
            const warningBox = new St.BoxLayout({
                orientation: Clutter.Orientation.HORIZONTAL,
                style_class: 'mac-wg-blur-warning',
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
            });
            const warnIcon = new St.Icon({
                icon_name: 'dialog-warning-symbolic',
                style_class: 'mac-wg-warn-icon',
                icon_size: 22,
            });
            const warnLabel = new St.Label({
                text: es
                    ? '⚠️ El Modo Blur está activo. Los widgets de escritorio requieren el Modo Liquid Glass y no están disponibles en Blur.'
                    : '⚠️ Blur Mode is active. Desktop widgets require Liquid Glass mode and are not supported in Blur mode.',
                style_class: 'mac-wg-warn-label',
                y_align: Clutter.ActorAlign.CENTER,
            });
            warnLabel.clutter_text.line_wrap = true;
            warningBox.add_child(warnIcon);
            warningBox.add_child(warnLabel);
            parentBox.add_child(warningBox);
        }

        const widgets = [
            {
                id: 'clock-glass-text',
                category: 'clock',
                title: es ? 'Reloj de Texto Glass' : 'Glass Text Clock',
                subtitle: es ? 'Tipografía Glass de macOS' : 'macOS Tahoe Glass Typography',
                desc: es ? 'Reloj grande de cristal líquido con fecha y dígitos tipográficos elegantes en el escritorio.' : 'Large liquid glass clock with date and elegant typographic digits on the desktop.',
                icon: 'preferences-system-time-symbolic',
                settingKey: 'clock-glass-text-enabled',
            },
            {
                id: 'clock-analog',
                category: 'clock',
                title: es ? 'Reloj Analógico' : 'Analog Clock',
                subtitle: es ? 'Esfera Analógica Clásica' : 'Classic Analog Dial',
                desc: es ? 'Elegante reloj de aguja suizo con segundero fluido y cristal reflectante estilo Cupertino.' : 'Swiss-style clock with fluid sweeping seconds and reflective glass.',
                icon: 'preferences-system-time-symbolic',
                settingKey: 'clock-analog-enabled',
            },
            {
                id: 'clock-digital',
                category: 'clock',
                title: es ? 'Reloj Digital Moderno' : 'Modern Digital Clock',
                subtitle: es ? 'Pantalla Numérica Digital' : 'Digital Numeric Display',
                desc: es ? 'Visualización precisa de fecha, hora digital y segundos con fondo de cristal.' : 'Accurate digital time, date and seconds with translucent glass backdrop.',
                icon: 'preferences-system-time-symbolic',
                settingKey: 'clock-digital-enabled',
            },
            {
                id: 'calendar',
                category: 'calendar',
                title: es ? 'Calendario Mensual' : 'Monthly Calendar',
                subtitle: es ? 'Mes actual y Eventos' : 'Current Month & Events',
                desc: es ? 'Cuadrícula mensual del calendario con indicación del día de hoy y eventos programados.' : 'Monthly calendar grid highlighting today and upcoming scheduled events.',
                icon: 'x-office-calendar-symbolic',
                settingKey: 'calendar-enabled',
            },
            {
                id: 'weather',
                category: 'weather',
                title: es ? 'Tiempo Meteorológico' : 'Weather',
                subtitle: es ? 'Condición actual y Previsión' : 'Current Conditions & Forecast',
                desc: es ? 'Temperatura local en tiempo real, sensación térmica y previsión meteorológica animada.' : 'Real-time local temperature, feels-like and animated weather forecast.',
                icon: 'weather-clear-symbolic',
                settingKey: 'weather-enabled',
            },
            {
                id: 'music',
                category: 'music',
                title: es ? 'Reproductor de Música' : 'Music Player',
                subtitle: es ? 'Control Multimedia y Carátula' : 'Media Controls & Artwork',
                desc: es ? 'Muestra la canción actual, controles multimedia y carátula del álbum en reproducción.' : 'Displays current track, playback controls and playing album artwork.',
                icon: 'audio-x-generic-symbolic',
                settingKey: 'music-enabled',
            },
            {
                id: 'timer',
                category: 'timer',
                title: es ? 'Temporizador' : 'Timer',
                subtitle: es ? 'Cuenta atrás y Cronómetro' : 'Countdown & Stopwatch',
                desc: es ? 'Temporizador circular interactivo con inicio rápido y cuenta regresiva.' : 'Interactive circular timer with quick start and countdown display.',
                icon: 'alarm-symbolic',
                settingKey: 'timer-enabled',
            },
            {
                id: 'city-1',
                category: 'clock',
                title: es ? 'Reloj Mundial' : 'World Clock',
                subtitle: es ? 'Ciudades Internacionales' : 'International Cities',
                desc: es ? 'Horas locales de las principales capitales del mundo con diferencia horaria.' : 'Local time for major world capitals with time difference indicators.',
                icon: 'preferences-system-time-symbolic',
                settingKey: 'city-1-enabled',
            },
        ];

        for (const w of widgets) {
            const card = this._createWidgetCard(w);
            parentBox.add_child(card.actor);
            this._widgetCards.push({ ...w, actor: card.actor, actionBtn: card.actionBtn });
        }
    }

    _createWidgetCard(w) {
        const cardBox = new St.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
            style_class: 'mac-wg-item-card',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });

        // 1. Info Box
        const infoBox = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'mac-wg-item-info',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });

        const titleLabel = new St.Label({
            text: w.title,
            style_class: 'mac-wg-item-title',
        });
        const subLabel = new St.Label({
            text: w.subtitle,
            style_class: 'mac-wg-item-subtitle',
        });
        const descLabel = new St.Label({
            text: w.desc,
            style_class: 'mac-wg-item-desc',
        });
        descLabel.clutter_text.line_wrap = true;
        descLabel.clutter_text.ellipsize = Pango.EllipsizeMode.END;

        infoBox.add_child(titleLabel);
        infoBox.add_child(subLabel);
        infoBox.add_child(descLabel);
        cardBox.add_child(infoBox);

        // 3. Action Button
        const actionBtn = new St.Button({
            style_class: 'mac-wg-action-btn',
            can_focus: true,
            reactive: true,
            y_align: Clutter.ActorAlign.CENTER,
        });

        actionBtn.connect('clicked', () => {
            if (!this._settings) return;
            const current = this._settings.get_boolean(w.settingKey);
            this._settings.set_boolean(w.settingKey, !current);
            this._updateActionButton(actionBtn, !current);
        });

        const isEnabled = this._settings ? this._settings.get_boolean(w.settingKey) : false;
        this._updateActionButton(actionBtn, isEnabled);

        cardBox.add_child(actionBtn);

        return { actor: cardBox, actionBtn };
    }

    _updateActionButton(btn, isEnabled) {
        const es = isSpanishLocale();
        if (isEnabled) {
            btn.label = es ? '✓ En el escritorio' : '✓ On Desktop';
            btn.style_class = 'mac-wg-action-btn active';
        } else {
            btn.label = es ? '+ Añadir' : '+ Add';
            btn.style_class = 'mac-wg-action-btn';
        }
    }

    _syncButtonStates() {
        if (!this._settings) return;
        for (const item of this._widgetCards) {
            const isEnabled = this._settings.get_boolean(item.settingKey);
            this._updateActionButton(item.actionBtn, isEnabled);
        }
    }

    _selectCategory(catId) {
        this._activeCategory = catId;
        for (const [id, btn] of this._categoryButtons) {
            if (id === catId)
                btn.style_class = 'mac-wg-cat-btn active';
            else
                btn.style_class = 'mac-wg-cat-btn';
        }

        for (const item of this._widgetCards) {
            const visible = (catId === 'all' || item.category === catId);
            item.actor.visible = visible;
        }
    }

    destroy() {
        for (const id of this._settingsSignals) {
            this._settings?.disconnect(id);
        }
        this._settingsSignals = [];
        if (this._dialog) {
            this._dialog.destroy();
            this._dialog = null;
        }
        this._widgetCards = [];
        this._categoryButtons.clear();
    }
}
