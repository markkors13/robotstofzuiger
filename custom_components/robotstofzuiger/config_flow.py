"""Config flow en options flow voor de Robotstofzuiger."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import callback
from homeassistant.helpers import selector

from .const import CONF_NAAM, CONF_VACUUM, DOMAIN


class RobotstofzuigerConfigFlow(ConfigFlow, domain=DOMAIN):
    """Kies de stofzuiger en de naam die het paneel toont."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(title=user_input[CONF_NAAM], data=user_input)
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_VACUUM): selector.EntitySelector(
                        selector.EntitySelectorConfig(domain="vacuum")
                    ),
                    vol.Required(CONF_NAAM, default="Rocky"): selector.TextSelector(),
                }
            ),
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return RobotstofzuigerOptionsFlow()


class RobotstofzuigerOptionsFlow(OptionsFlow):
    """Naam wijzigen."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            # Kamerinstellingen uit het paneel bewaren.
            return self.async_create_entry(data={**self.config_entry.options, **user_input})
        huidig = self.config_entry.options.get(CONF_NAAM) or self.config_entry.data.get(CONF_NAAM, "")
        return self.async_show_form(
            step_id="init",
            data_schema=vol.Schema({vol.Required(CONF_NAAM, default=huidig): selector.TextSelector()}),
        )
