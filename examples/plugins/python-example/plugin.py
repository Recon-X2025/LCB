"""
Example Python Plugin
"""


class Plugin:
    """Example Python plugin for Local Cloud in a Box"""
    
    async def on_install(self, context):
        """Called when plugin is installed"""
        storage = context['storage']
        plugin_id = context['plugin_id']
        logger = context.get('logger')
        
        if logger:
            logger.info(f'Installing plugin {plugin_id}')
        
        # Create initial configuration
        await storage.put(f'plugin:{plugin_id}:config', {
            'enabled': False,
            'settings': {
                'message': 'Hello from Python plugin!'
            },
            'version': '1.0.0'
        })
        
        if logger:
            logger.info(f'Plugin {plugin_id} installed successfully')
    
    async def on_enable(self, context):
        """Called when plugin is enabled"""
        service_registry = context['service_registry']
        plugin_id = context['plugin_id']
        logger = context.get('logger')
        
        if logger:
            logger.info(f'Enabling plugin {plugin_id}')
        
        # Register a service
        await service_registry.register({
            'id': f'{plugin_id}-service',
            'name': 'Example Python Plugin Service',
            'description': 'Example service from Python plugin',
            'version': '1.0.0',
            'start': self._start_service,
            'stop': self._stop_service
        })
        
        if logger:
            logger.info(f'Plugin {plugin_id} enabled successfully')
    
    async def on_disable(self, context):
        """Called when plugin is disabled"""
        service_registry = context['service_registry']
        plugin_id = context['plugin_id']
        logger = context.get('logger')
        
        if logger:
            logger.info(f'Disabling plugin {plugin_id}')
        
        # Stop and unregister service
        try:
            await service_registry.stop(f'{plugin_id}-service')
            await service_registry.unregister(f'{plugin_id}-service')
        except Exception as e:
            if logger:
                logger.warn(f'Error stopping service: {str(e)}')
        
        if logger:
            logger.info(f'Plugin {plugin_id} disabled successfully')
    
    async def on_uninstall(self, context):
        """Called when plugin is uninstalled"""
        storage = context['storage']
        plugin_id = context['plugin_id']
        logger = context.get('logger')
        
        if logger:
            logger.info(f'Uninstalling plugin {plugin_id}')
        
        # Delete all plugin data
        try:
            keys = await storage.list(f'plugin:{plugin_id}:')
            for key in keys:
                await storage.delete(key)
            if logger:
                logger.info(f'Deleted {len(keys)} keys for plugin {plugin_id}')
        except Exception as e:
            if logger:
                logger.warn(f'Error cleaning up plugin data: {str(e)}')
        
        if logger:
            logger.info(f'Plugin {plugin_id} uninstalled successfully')
    
    async def on_upgrade(self, context):
        """Called when plugin is upgraded"""
        storage = context['storage']
        plugin_id = context['plugin_id']
        old_version = context['old_version']
        new_version = context['new_version']
        logger = context.get('logger')
        
        if logger:
            logger.info(f'Upgrading plugin {plugin_id} from {old_version} to {new_version}')
        
        # Migrate configuration if needed
        config = await storage.get(f'plugin:{plugin_id}:config')
        if config:
            config['version'] = new_version
            await storage.put(f'plugin:{plugin_id}:config', config)
        
        if logger:
            logger.info(f'Plugin {plugin_id} upgraded successfully')
    
    async def _start_service(self):
        """Start the plugin service"""
        return {'status': 'running'}
    
    async def _stop_service(self):
        """Stop the plugin service"""
        return {'status': 'stopped'}

